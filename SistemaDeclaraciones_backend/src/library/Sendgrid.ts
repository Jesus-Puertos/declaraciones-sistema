import CreateError from 'http-errors';
// import Sendgrid from '@sendgrid/mail';
import { StatusCodes } from 'http-status-codes';
import { strings } from '../config';
import nodemailer from  'nodemailer';
import fs from 'fs';
import Path from 'path';
// import Mail from "nodemailer/lib/mailer"

// OMAR: 04/05/2023: Se dejan los nombres de los métodos pero se cambia la funcionalidad para
// eliminar la necesidad de usar sendgrid y poder usar un servidor de correo SMTP
export class SendgridClient {
  private static readonly defaultAssetsDir = '/frontend-assets';

  private static isValidEmail(email: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  private static isValidFromAddress(from: string): boolean {
    return SendgridClient.isValidEmail(from) || /^.+\s<[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+>$/.test(from);
  }

  private static buildFromAddress(): string {
    const configuredFrom = `${process.env.CORREO_REMITENTE || ''}`.trim();
    const senderName = `${process.env.CORREO_NOMBRE_REMITENTE || ''}`.trim();
    const smtpUser = `${process.env.CORREO_USUARIO || ''}`.trim();
    const smtpHost = `${process.env.CORREO_SERVIDOR || ''}`.trim().toLowerCase();

    let from = configuredFrom;

    if (!from) {
      if (SendgridClient.isValidEmail(smtpUser)) {
        from = smtpUser;
      } else if (smtpHost === 'smtp.resend.com' || smtpHost.endsWith('.resend.com')) {
        // Resend SMTP authenticates with the literal user "resend", but the visible sender must be an email address.
        from = 'onboarding@resend.dev';
      }
    }

    if (!from) {
      throw CreateError(
        StatusCodes.INTERNAL_SERVER_ERROR,
        'Configura CORREO_REMITENTE con un correo valido para el campo from.',
      );
    }

    if (senderName && SendgridClient.isValidEmail(from)) {
      return `${senderName} <${from}>`;
    }

    if (!SendgridClient.isValidFromAddress(from)) {
      throw CreateError(
        StatusCodes.INTERNAL_SERVER_ERROR,
        'Configura CORREO_REMITENTE con formato "correo@dominio.com" o "Nombre <correo@dominio.com>".',
      );
    }

    return from;
  }

  private static getFrontendBaseUrl(): string {
    const configuredUrl = `${process.env.FE_RESET_PASSWORD_URL || ''}`.trim();
    const sanitizedUrl = configuredUrl
      .replace(/\/restablecer-contrasena\/?$/i, '')
      .replace(/\/$/, '');

    if (!sanitizedUrl) {
      throw CreateError(
        StatusCodes.INTERNAL_SERVER_ERROR,
        'Configura FE_RESET_PASSWORD_URL con la URL publica del frontend.',
      );
    }

    return sanitizedUrl;
  }

  private static buildResetPasswordUrl(token: string): string {
    return `${SendgridClient.getFrontendBaseUrl()}/restablecer-contrasena?token=${encodeURIComponent(token)}`;
  }

  private static getBrandAssetsDir(): string {
    return `${process.env.CORREO_ASSETS_DIR || SendgridClient.defaultAssetsDir}`.trim();
  }

  private static buildInlineLogoAttachment(
    fileName: string,
    cid: string,
  ): { filename: string; path: string; cid: string; contentDisposition: 'inline' } | null {
    const sanitizedFileName = Path.basename(`${fileName || ''}`.trim());

    if (!sanitizedFileName) {
      return null;
    }

    const assetPath = Path.join(SendgridClient.getBrandAssetsDir(), sanitizedFileName);

    if (!fs.existsSync(assetPath)) {
      return null;
    }

    return {
      filename: sanitizedFileName,
      path: assetPath,
      cid,
      contentDisposition: 'inline',
    };
  }

  private static hasBrandAsset(fileName: string): boolean {
    return SendgridClient.buildInlineLogoAttachment(fileName, 'preview-cid') !== null;
  }

  private static buildBrandAttachments(): Array<any> {
    const attachments = [];
    const primaryLogo = SendgridClient.buildInlineLogoAttachment(
      `${process.env.CORREO_LOGO_PRINCIPAL || 'pdn.png'}`,
      'logo-principal',
    );
    const secondaryLogo = SendgridClient.buildInlineLogoAttachment(
      `${process.env.CORREO_LOGO_SECUNDARIO || ''}`,
      'logo-secundario',
    );

    if (primaryLogo) {
      attachments.push(primaryLogo);
    }

    if (secondaryLogo) {
      attachments.push(secondaryLogo);
    }

    return attachments;
  }

  private static buildEmailHtml(content: {
    title: string;
    intro: string;
    detail?: string;
    buttonLabel?: string;
    buttonUrl?: string;
  }): string {
    const senderName = `${process.env.CORREO_NOMBRE_REMITENTE || 'Sistema Declara'}`.trim();
    const accentColor = `${process.env.CORREO_COLOR_PRIMARIO || '#8b1e3f'}`.trim();
    const primaryLogo = `${process.env.CORREO_LOGO_PRINCIPAL || 'pdn.png'}`.trim();
    const secondaryLogo = `${process.env.CORREO_LOGO_SECUNDARIO || ''}`.trim();
    const hasPrimaryLogo = SendgridClient.hasBrandAsset(primaryLogo);
    const hasSecondaryLogo = SendgridClient.hasBrandAsset(secondaryLogo);

    const primaryLogoHtml = hasPrimaryLogo
      ? `<img src="cid:logo-principal" alt="${senderName}" style="max-height:72px; max-width:220px; display:block;" />`
      : `<div style="font-size:22px; font-weight:700; color:${accentColor};">${senderName}</div>`;

    const secondaryLogoHtml = hasSecondaryLogo
      ? `<img src="cid:logo-secundario" alt="Logo institucional" style="max-height:64px; max-width:180px; display:block;" />`
      : '';

    const buttonHtml = content.buttonLabel && content.buttonUrl
      ? `
        <div style="margin:32px 0 24px 0;">
          <a
            href="${content.buttonUrl}"
            style="background:${accentColor}; color:#ffffff; text-decoration:none; padding:14px 24px; border-radius:8px; display:inline-block; font-weight:700;"
          >${content.buttonLabel}</a>
        </div>
      `
      : '';

    const detailHtml = content.detail
      ? `<p style="margin:0 0 16px 0; color:#4b5563; line-height:1.7;">${content.detail}</p>`
      : '';

    const manualLinkHtml = content.buttonUrl
      ? `
        <p style="margin:24px 0 0 0; color:#6b7280; font-size:13px; line-height:1.6;">
          Si el boton no abre, copia y pega este enlace en tu navegador:<br />
          <a href="${content.buttonUrl}" style="color:${accentColor}; word-break:break-all;">${content.buttonUrl}</a>
        </p>
      `
      : '';

    return `
      <div style="background:#f3f4f6; margin:0; padding:24px 12px; font-family:Arial, Helvetica, sans-serif;">
        <div style="max-width:680px; margin:0 auto; background:#ffffff; border-radius:16px; overflow:hidden; box-shadow:0 8px 30px rgba(15,23,42,0.08);">
          <div style="padding:24px 28px; border-bottom:4px solid ${accentColor}; display:flex; align-items:center; justify-content:space-between; gap:16px; flex-wrap:wrap;">
            <div>${primaryLogoHtml}</div>
            <div>${secondaryLogoHtml}</div>
          </div>
          <div style="padding:32px 28px 24px 28px;">
            <div style="font-size:26px; line-height:1.3; font-weight:700; color:#111827; margin:0 0 16px 0;">${content.title}</div>
            <p style="margin:0 0 16px 0; color:#374151; line-height:1.7;">${content.intro}</p>
            ${detailHtml}
            ${buttonHtml}
            ${manualLinkHtml}
          </div>
          <div style="padding:20px 28px 28px 28px; color:#6b7280; font-size:13px; line-height:1.6;">
            Este correo fue enviado por ${senderName}.
          </div>
        </div>
      </div>
    `;
  }

  private static getMailErrorMessage(error: any): string {
    const response = `${error?.response || ''}`.trim();
    const responseCode = `${error?.responseCode || ''}`.trim();

    if (response.includes('Invalid `from` field')) {
      return 'Configura CORREO_REMITENTE con un correo valido en formato "correo@dominio.com" o "Nombre <correo@dominio.com>".';
    }

    if (
      responseCode === '550'
      && response.includes('You can only send testing emails to your own email address')
    ) {
      return 'El SMTP de Resend esta en modo de pruebas y solo puede enviar correos al email propietario de la cuenta. Verifica un dominio en Resend y usa CORREO_REMITENTE con ese dominio, o cambia a un servidor SMTP propio.';
    }

    if (response) {
      return `No fue posible enviar el correo: ${response}`;
    }

    return 'No fue posible enviar el correo con el servidor SMTP configurado.';
  }

  private static async send(message: any): Promise<boolean> {
    try {
      const transporter = nodemailer.createTransport({
        host: `${process.env.CORREO_SERVIDOR}`,
        port: parseInt(`${process.env.CORREO_PUERTO}`),
        secure: false,
        requireTLS: true,
        auth: {
          user: `${process.env.CORREO_USUARIO}`,
          pass: `${process.env.CORREO_CONTRASENA}`
        },
        logger: true,
        tls: {
          rejectUnauthorized: false
        }
      });

      await transporter.sendMail(message);

      return true;
    } catch(e: any) {
      throw CreateError(
        StatusCodes.INTERNAL_SERVER_ERROR,
        SendgridClient.getMailErrorMessage(e),
        {debug_info: {error: e}},
      );
    }
  }

  public static async sendRecoveryPassword(email: string, token: string): Promise<boolean> {
    const resetPasswordUrl = SendgridClient.buildResetPasswordUrl(token);
    const attachments = SendgridClient.buildBrandAttachments();
    const message = {
      to: email,
      from: SendgridClient.buildFromAddress(),
      subject: strings.subjectRecoveryEmail,
      text: strings.formatString(strings.textRecoveryEmail, {
        url: `${SendgridClient.getFrontendBaseUrl()}/restablecer-contrasena`,
        token: token,
      }),
      html: SendgridClient.buildEmailHtml({
        title: 'Recuperacion de contrasena',
        intro: 'Recibimos una solicitud para restablecer la contrasena de tu cuenta en el sistema de declaraciones.',
        detail: 'Para continuar, usa el siguiente boton. Por seguridad, este enlace tiene una vigencia limitada.',
        buttonLabel: 'Restablecer contrasena',
        buttonUrl: resetPasswordUrl,
      }),
      attachments,
    };

    return await SendgridClient.send(message);
  }

  public static async sendDeclarationFile(email: string, attachment: any): Promise<boolean> {
    const now = new Date(Date.now());
    const today = now.toISOString();
    const attachments = [
      ...SendgridClient.buildBrandAttachments(),
      {
        content: attachment,
        filename: `acuse-declaracion[${today}].pdf`,
        type: 'application/pdf',
        disposition: 'attachment'
      }
    ];
    const message = {
      to: email,
      from: SendgridClient.buildFromAddress(),
      subject: strings.subjectDeclarationFile,
      text: strings.textDeclarationFile,
      html: SendgridClient.buildEmailHtml({
        title: 'Acuse de declaracion presentada',
        intro: 'Adjuntamos el acuse y documento generado por el sistema para tu declaracion patrimonial y de intereses.',
        detail: 'Conserva este archivo como respaldo. La primera pagina corresponde al acuse de recepcion.',
      }),
      attachments
    };

    return await SendgridClient.send(message);
  }
}
