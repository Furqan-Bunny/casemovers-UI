import { useAuth as useAuthContext } from '@/contexts/auth-context';

export const useAuth = () => {
  const context = useAuthContext();
  
  const isAuthenticated = !!context.user;
  
  const hasRole = (role: string) => {
    // Super admin has access to all role-based content
    if (context.user?.isSuperAdmin && role === 'attorney') {
      return true;
    }
    // Internal users with medical practice admin flag can access medical role content
    if (role === 'medical' && context.user?.profile?.isMedicalPracticeAdmin === true) {
      return true;
    }
    return context.user?.profile?.role === role;
  };
  
  const hasPermission = (permission: string) => {
    // Permission logic can be implemented based on role
    const rolePermissions: Record<string, string[]> = {
      attorney: ['view_cases', 'edit_cases', 'view_documents', 'download_documents', 'view_billing'],
      medical: ['view_cases', 'view_documents', 'validate_documents'],
      case_manager: ['view_cases', 'edit_cases', 'view_documents', 'manage_users'],
      funding: ['view_cases', 'view_billing', 'approve_funding']
    };
    
    const userRole = context.user?.profile?.role;
    if (!userRole) return false;
    
    return rolePermissions[userRole]?.includes(permission) || false;
  };
  
  const canAccessRoute = (route: string) => {
    if (!context.user || !context.user.profile) return false;

    // Special handling for super admin
    if (context.user.isSuperAdmin) {
      return true; // Super admin can access all routes
    }

    // Internal users with medical practice admin flag can access medical routes
    if (context.user.profile.isMedicalPracticeAdmin === true && route.startsWith('/dashboard/medical')) {
      return true;
    }

    const roleRoutes: Record<string, string[]> = {
      case_manager: ['/dashboard/attorney', '/cases', '/documents'],
      attorney: ['/dashboard/attorney', '/cases', '/documents', '/billing'],
      medical: ['/dashboard/medical', '/cases', '/validation', '/patients', '/appointments', '/documents'],
      funding: ['/dashboard/attorney', '/cases', '/billing']
    };

    const allowedRoutes = roleRoutes[context.user.profile.role] || [];
    return allowedRoutes.some(allowedRoute => route.startsWith(allowedRoute));
  };
  
  return {
    ...context,
    isAuthenticated,
    hasRole,
    hasPermission,
    canAccessRoute
  };
};