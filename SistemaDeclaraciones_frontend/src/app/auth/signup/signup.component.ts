import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { finalize } from 'rxjs/operators';

import { environment } from '@env/environment';
import { Logger, UntilDestroy, untilDestroyed } from '@core';
import { MatSnackBar } from '@angular/material/snack-bar';

import { AuthenticationService } from '../authentication.service';

const log = new Logger('Signup');

@UntilDestroy()
@Component({
  selector: 'app-signup',
  templateUrl: './signup.component.html',
  styleUrls: ['./signup.component.scss'],
})
export class SignupComponent implements OnInit, OnDestroy {
  version: string | null = environment.version;
  error: string | undefined;
  signupForm!: FormGroup;
  isLoading = false;

  constructor(
    private router: Router,
    private route: ActivatedRoute,
    private formBuilder: FormBuilder,
    private authenticationService: AuthenticationService,
    private snackBar: MatSnackBar
  ) {
    this.createForm();
  }

  ngOnInit() {}

  ngOnDestroy() {}

  signup() {
    this.isLoading = true;
    const formVal = this.signupForm.value;

    if (formVal.primerApellido == null || formVal.primerApellido === '') {
      formVal.primerApellido = ' ';
    }

    this.authenticationService
      .signup(formVal)
      .pipe(
        finalize(() => {
          this.signupForm.markAsPristine();
          this.isLoading = false;
        }),
        untilDestroyed(this)
      )
      .subscribe(
        () => {
          log.debug(`successfully signed up`);
          this.openSnackBar('Usuario registrado exitosamente', 'Aceptar');
          this.router.navigate([this.route.snapshot.queryParams.redirect || '/'], { replaceUrl: true });
        },
        (error) => {
          log.debug(`Signup error: ${error}`);
          const errorMessage = this.getSignupErrorMessage(error);
          this.error = errorMessage;
          this.openSnackBar(errorMessage, 'Aceptar');
        }
      );
  }

  openSnackBar(message: string, action: string) {
    this.snackBar.open(message, action, {
      duration: 3000,
    });
  }

  private getSignupErrorMessage(error: any): string {
    const graphQLError =
      error?.graphQLErrors?.[0]?.message ||
      error?.networkError?.result?.errors?.[0]?.message ||
      error?.networkError?.error?.errors?.[0]?.message ||
      error?.error?.errors?.[0]?.message;

    if (graphQLError) {
      return graphQLError;
    }

    const connectivityMessage = `${error?.message || ''} ${error?.networkError?.message || ''}`;
    const isConnectivityIssue =
      error?.status === 0 ||
      error?.networkError?.statusCode === 0 ||
      /failed to fetch|networkerror|err_connection|load failed/i.test(connectivityMessage);

    if (isConnectivityIssue) {
      return 'No fue posible conectar con el servidor. Verifica la URL del backend y que el puerto 3000 o el proxy /api esten disponibles.';
    }

    return 'Ocurrio un error al registrar el usuario.';
  }

  private createForm() {
    this.signupForm = this.formBuilder.group({
      nombre: ['', Validators.required],
      primerApellido: [''],
      segundoApellido: [''],
      username: [
        '',
        [
          Validators.required,
          Validators.pattern(
            /^(?:[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*|"(?:[\x01-\x08\x0b\x0c\x0e-\x1f\x21\x23-\x5b\x5d-\x7f]|\\[\x01-\x09\x0b\x0c\x0e-\x7f])*")@(?:(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?|\[(?:(?:(2(5[0-5]|[0-4][0-9])|1[0-9][0-9]|[1-9]?[0-9]))\.){3}(?:(2(5[0-5]|[0-4][0-9])|1[0-9][0-9]|[1-9]?[0-9])|[a-z0-9-]*[a-z0-9]:(?:[\x01-\x08\x0b\x0c\x0e-\x1f\x21-\x5a\x53-\x7f]|\\[\x01-\x09\x0b\x0c\x0e-\x7f])+)\])$/i
          ),
        ],
      ],
      curp: [
        '',
        [
          Validators.required,
          Validators.pattern(
            /^([A-Z][AEIOUX][A-Z]{2}\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])[HM](?:AS|B[CS]|C[CLMSH]|D[FG]|G[TR]|HG|JC|M[CNS]|N[ETL]|OC|PL|Q[TR]|S[PLR]|T[CSL]|VZ|YN|ZS)[B-DF-HJ-NP-TV-Z]{3}[A-Z\d])(\d)$/i
          ),
        ],
      ],
      rfc: [
        '',
        [
          Validators.required,
          Validators.pattern(/^([A-Z\u00D1&]{3,4}) ?(?:- ?)?(\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])) ?(?:- ?)?([A-Z\d]{2})([A\d])$/i),
        ],
      ],
      contrasena: ['', [Validators.required, Validators.minLength(4), Validators.maxLength(20)]],
      confirmarContrasena: ['', [Validators.required, Validators.minLength(4), Validators.maxLength(20)]],
    });
  }
}
