export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  role: string;
  onboardingCompleted: boolean;
  missionFocus?: string;
  organization?: string;
  favoriteNoradIds?: number[];
  createdAt: string;
}

export interface OAuthProvidersStatus {
  google: boolean;
}

export interface AuthResponse {
  user: AuthUser;
  token: string;
}

export interface ForgotPasswordResponse {
  message: string;
  devResetToken?: string;
}
