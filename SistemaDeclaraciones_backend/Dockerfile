FROM node:16.20.2-alpine3.17

MAINTAINER Omar López <darkoware@gmail.com>

ADD . /backend
WORKDIR /backend

ARG NODE_ENV

RUN npm ci \
&& npm run build \
&& npm cache clean --force

EXPOSE ${PORT}

CMD ["npm", "start"]
