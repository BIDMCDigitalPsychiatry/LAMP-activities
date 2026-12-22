/// <reference types="react-scripts" />

declare namespace NodeJS {
  interface ProcessEnv {
    REACT_APP_UPLOAD_API_URL?: string;
    REACT_APP_UPLOAD_AUTH_HEADER?: string;
  }
}
