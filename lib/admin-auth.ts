interface AdminInfo {
  email: string;
  displayName: string;
  role: string;
  permissions: string[];
}

export class AdminAuthService {
  private static adminInfo: AdminInfo | null = null;

  static async login(email: string, password: string): Promise<{ success: boolean; error?: string; admin?: AdminInfo }> {
    try {
      const response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include', // Important: Include cookies in the request
        body: JSON.stringify({ email, password })
      });

      const data = await response.json();

      if (response.ok && data.success) {
        // Store admin info in memory (not sensitive session data)
        this.adminInfo = data.admin;
        return { success: true, admin: data.admin };
      }

      return { success: false, error: data.error || 'Login failed' };
    } catch (error) {
      return { success: false, error: 'Failed to connect to admin service' };
    }
  }

  static async verifySession(): Promise<{ valid: boolean; admin?: any }> {
    try {
      // Verify session with backend (cookie is sent automatically)
      const response = await fetch('/api/admin/verify-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include' // Include cookies
      });

      const data = await response.json();

      if (response.ok && data.valid) {
        // Update admin info in memory
        this.adminInfo = data.admin;
        return { valid: true, admin: data.admin };
      }

      return { valid: false };
    } catch (error) {
      return { valid: false };
    }
  }

  static async logout(): Promise<void> {
    try {
      // Notify backend about logout (cookie is sent automatically)
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include'
      });
    } catch (error) {
    }

    // Clear admin info from memory
    this.adminInfo = null;
  }

  static isAuthenticated(): boolean {
    // Check if we have admin info in memory
    // Real verification happens via verifySession()
    return this.adminInfo !== null;
  }

  static getAdmin(): AdminInfo | null {
    return this.adminInfo;
  }

  static hasPermission(permission: string): boolean {
    if (!this.adminInfo) return false;
    
    return this.adminInfo.permissions.includes('all') || 
           this.adminInfo.permissions.includes(permission);
  }

  static async refreshSession(): Promise<boolean> {
    const result = await this.verifySession();
    return result.valid;
  }

  static async getAdminInfo(): Promise<any | null> {
    try {
      const response = await fetch('/api/admin/profile', {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include'
      });

      if (response.ok) {
        const data = await response.json();
        return data.admin || null;
      }
      return null;
    } catch (error) {
      console.error('Failed to get admin info:', error);
      return null;
    }
  }
}