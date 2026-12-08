export type AuthActionState = {
  error?:
    "invalid" | "validation" | "rateLimited" | "generic" | "emailTaken" | "passwordsDoNotMatch";
};
