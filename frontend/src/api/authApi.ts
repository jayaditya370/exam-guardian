import api from './config';

interface LoginCredentials {
  email: string;
  password: string;
}

interface RegisterData extends LoginCredentials {
  username: string;
  role: 'student' | 'instructor';
}

interface AuthResponse {
  success: boolean;
  token: string;
  user: {
    id: string;
    username: string;
    email: string;
    role: string;
  };
}

interface UserResponse {
  success: boolean;
  user: {
    id: string;
    username: string;
    email: string;
    role: string;
  };
}

export const authApi = {
  login: async (credentials: LoginCredentials): Promise<AuthResponse> => {
    const { data } = await api.post<AuthResponse>('/api/auth/login', credentials);
    return data;
  },

  register: async (data: RegisterData): Promise<AuthResponse> => {
    const { data: responseData } = await api.post<AuthResponse>('/api/auth/register', data);
    return responseData;
  },

  getCurrentUser: async (): Promise<UserResponse> => {
    const { data } = await api.get<UserResponse>('/api/auth/me');
    return data;
  },
};