import React, { createContext, useContext, useState, ReactNode, useEffect } from 'react';
import { authApi } from '@/api/authApi';

interface User {
  id: string;
  username: string;
  email: string;
  role: 'student' | 'instructor';
}

interface AuthContextType {
  user: User | null;
  login: (email: string, password: string) => Promise<boolean>;
  register: (username: string, email: string, password: string, role: 'student' | 'instructor') => Promise<boolean>;
  logout: () => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      authApi.getCurrentUser()
        .then((response: any) => {
          if (response.user && (response.user.role === 'student' || response.user.role === 'instructor')) {
            setUser({
              id: response.user.id,
              username: response.user.username,
              email: response.user.email,
              role: response.user.role as 'student' | 'instructor'
            });
          }
        })
        .catch(() => {
          localStorage.removeItem('token');
          setUser(null);
        });
    }
  }, []);

  const login = async (email: string, password: string): Promise<boolean> => {
    try {
      const response = await authApi.login({ email, password });
      if (response.user && (response.user.role === 'student' || response.user.role === 'instructor')) {
        localStorage.setItem('token', response.token);
        setUser({
          id: response.user.id,
          username: response.user.username,
          email: response.user.email,
          role: response.user.role as 'student' | 'instructor'
        });
        return true;
      }
      return false;
    } catch (error) {
      return false;
    }
  };

  const register = async (username: string, email: string, password: string, role: 'student' | 'instructor'): Promise<boolean> => {
    try {
      const response = await authApi.register({ username, email, password, role });
      if (response.user && (response.user.role === 'student' || response.user.role === 'instructor')) {
        localStorage.setItem('token', response.token);
        setUser({
          id: response.user.id,
          username: response.user.username,
          email: response.user.email,
          role: response.user.role as 'student' | 'instructor'
        });
        return true;
      }
      return false;
    } catch (error) {
      return false;
    }
  };

  const logout = () => {
    localStorage.removeItem('token');
    setUser(null);
  };

  const isAuthenticated = !!user;

  return (
    <AuthContext.Provider value={{ user, login, register, logout, isAuthenticated }}>
      {children}
    </AuthContext.Provider>
  );
};