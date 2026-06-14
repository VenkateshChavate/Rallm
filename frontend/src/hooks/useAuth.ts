import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { AuthTokens } from '@/types';

export function useAuth() {
  const router = useRouter();
  const { setAuth, logout: storeLogout, user, isAuthenticated } = useAuthStore();

  const loginMutation = useMutation({
    mutationFn: (data: { email: string; password: string }) =>
      api.post<AuthTokens>('/auth/login', data),
    onSuccess: (res) => {
      setAuth(res.data.user, res.data.access_token, res.data.refresh_token);
      toast.success('Welcome back!');
      router.push('/chat');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.detail || 'Login failed');
    },
  });

  const registerMutation = useMutation({
    mutationFn: (data: { email: string; username: string; password: string; full_name?: string }) =>
      api.post<AuthTokens>('/auth/register', data),
    onSuccess: (res) => {
      setAuth(res.data.user, res.data.access_token, res.data.refresh_token);
      toast.success('Account created!');
      router.push('/chat');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.detail || 'Registration failed');
    },
  });

  const logout = () => {
    storeLogout();
    router.push('/login');
    toast.success('Signed out');
  };

  return {
    user,
    isAuthenticated,
    login: loginMutation.mutate,
    loginAsync: loginMutation.mutateAsync,
    register: registerMutation.mutate,
    registerAsync: registerMutation.mutateAsync,
    logout,
    isLoggingIn: loginMutation.isPending,
    isRegistering: registerMutation.isPending,
  };
}
