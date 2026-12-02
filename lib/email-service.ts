import * as brevo from '@getbrevo/brevo';

interface EmailTemplate {
  to: string;
  subject: string;
  html: string;
  text?: string;
  attachments?: { name: string; content: string }[];
}

interface InvitationEmailData {
  practiceName: string;
  contactName: string;
  contactEmail: string;
  loginEmail: string;
  temporaryPassword: string;
  portalUrl: string;
  expiresIn?: string;
}

interface ReactivationEmailData {
  practiceName: string;
  contactEmail: string;
  portalUrl: string;
}

interface PasswordResetEmailData {
  name: string;
  email: string;
  resetToken: string;
  expiresIn: string;
}

export class EmailService {
  private static apiKey = process.env.BREVO_API_KEY;
  private static fromEmail = process.env.EMAIL_FROM || 'noreply@casemover.com';
  private static fromName = process.env.EMAIL_FROM_NAME || 'CaseMover';
  private static provider = process.env.EMAIL_PROVIDER || 'console'; // 'brevo' or 'console' for testing

  // Get the correct base URL based on environment
  private static getBaseUrl(): string {
    // Always use production URL for emails
    return 'https://www.casemovers.com';
  }

  static async sendEmail(template: EmailTemplate): Promise<boolean> {
    try {
      
      if (this.provider === 'console') {
        // 'console' is the testing provider — it does NOT actually send.
        // Warn loudly if this is hit in production (EMAIL_PROVIDER not set to 'brevo').
        if (process.env.NODE_ENV === 'production') {
          console.error(`[EmailService] EMAIL_PROVIDER is 'console' in production — email to ${template.to} was NOT sent. Set EMAIL_PROVIDER=brevo.`);
        }
        return true;
      }

      if (this.provider === 'brevo') {
        return await this.sendViaBrevo(template);
      }

      console.error(`[EmailService] Unknown EMAIL_PROVIDER '${this.provider}' — email to ${template.to} not sent`);
      return false;
    } catch (error: any) {
      console.error(`[EmailService] sendEmail error for ${template.to}:`, error?.message || error);
      return false;
    }
  }

  private static async sendViaBrevo(template: EmailTemplate): Promise<boolean> {
    try {
      if (!this.apiKey) {
        console.error('[EmailService] Brevo send aborted: BREVO_API_KEY is not set');
        return false;
      }

      if (!this.fromEmail) {
        console.error('[EmailService] Brevo send aborted: EMAIL_FROM is not set');
        return false;
      }

      // Configure Brevo API client
      const apiInstance = new brevo.TransactionalEmailsApi();
      apiInstance.setApiKey(brevo.TransactionalEmailsApiApiKeys.apiKey, this.apiKey);

      const sendSmtpEmail = new brevo.SendSmtpEmail();

      sendSmtpEmail.subject = template.subject;
      sendSmtpEmail.htmlContent = template.html;
      if (template.text) {
        sendSmtpEmail.textContent = template.text;
      }
      
      sendSmtpEmail.sender = {
        name: this.fromName,
        email: this.fromEmail
      };
      
      sendSmtpEmail.to = [{
        email: template.to
      }];

      // Add attachments if present
      if (template.attachments && template.attachments.length > 0) {
        sendSmtpEmail.attachment = template.attachments.map(att => ({
          name: att.name,
          content: att.content,
        }));
      }

      // Send the email
      await apiInstance.sendTransacEmail(sendSmtpEmail);

      return true;
    } catch (error: any) {
      // Surface the real Brevo failure reason (rate limit, blocked recipient, attachment too large, etc.)
      const detail = error?.response?.body || error?.response?.text || error?.message || error;
      console.error(`[EmailService] Brevo send FAILED for ${template.to}:`, JSON.stringify(detail));
      return false;
    }
  }

  // Email Templates
  static generateInvitationEmail(data: InvitationEmailData): EmailTemplate {
    const baseUrl = this.getBaseUrl();
    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Welcome to CaseMover Portal</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f5f5f5;">
  <div style="max-width: 600px; margin: 40px auto; background-color: white; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
    <!-- Header -->
    <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 40px 30px; text-align: center;">
      <h1 style="margin: 0; color: white; font-size: 28px; font-weight: 600;">Welcome to CaseMover Portal!</h1>
    </div>

    <!-- Content -->
    <div style="padding: 40px 30px;">
      <p style="margin: 0 0 20px 0; color: #333; font-size: 16px;">Dear ${data.contactName},</p>
      
      <p style="margin: 0 0 30px 0; color: #666; font-size: 15px; line-height: 1.6;">
        Your secure portal account for <strong style="color: #333;">${data.practiceName}</strong> has been created. 
        You can now access the CaseMover platform to manage your cases, documents, and patient information.
      </p>

      <!-- Credentials Box -->
      <div style="background-color: #f8f9fa; padding: 25px; border-radius: 6px; margin: 30px 0; border-left: 4px solid #667eea;">
        <h3 style="margin: 0 0 20px 0; color: #333; font-size: 18px;">Your Login Credentials:</h3>
        <table style="width: 100%; border-collapse: collapse;">
          <tr>
            <td style="padding: 8px 0; color: #666; font-size: 14px;">Portal URL:</td>
            <td style="padding: 8px 0; font-size: 14px;">
              <a href="${baseUrl}" style="color: #667eea; text-decoration: none;">${baseUrl}</a>
            </td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #666; font-size: 14px;">Email:</td>
            <td style="padding: 8px 0; font-size: 14px; font-family: monospace; color: #333; font-weight: 600;">${data.loginEmail}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #666; font-size: 14px;">Temporary Password:</td>
            <td style="padding: 8px 0; font-size: 14px; font-family: monospace; color: #333; font-weight: 600;">${data.temporaryPassword}</td>
          </tr>
        </table>
      </div>

      <!-- Important Notice -->
      <div style="background-color: #fff3cd; padding: 20px; border-radius: 6px; margin: 30px 0; border-left: 4px solid #ffc107;">
        <h4 style="margin: 0 0 12px 0; color: #856404; font-size: 16px;">⚠️ Important Security Information:</h4>
        <ul style="margin: 0; padding-left: 20px; color: #856404; font-size: 14px; line-height: 1.6;">
          <li>You will be required to change your password on first login</li>
          <li>This temporary password expires in ${data.expiresIn || '72 hours'}</li>
          <li>Keep your credentials secure and do not share them with anyone</li>
        </ul>
      </div>

      <!-- CTA Button -->
      <div style="text-align: center; margin: 40px 0;">
        <a href="${baseUrl}/auth/signin" 
           style="display: inline-block; padding: 14px 32px; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; text-decoration: none; border-radius: 6px; font-size: 16px; font-weight: 600; box-shadow: 0 4px 6px rgba(50,50,93,0.11), 0 1px 3px rgba(0,0,0,0.08);">
          Sign In to Your Account
        </a>
      </div>

      <!-- Next Steps -->
      <div style="background-color: #f8f9fa; padding: 20px; border-radius: 6px; margin: 30px 0;">
        <h4 style="margin: 0 0 12px 0; color: #333; font-size: 16px;">What happens next?</h4>
        <ol style="margin: 0; padding-left: 20px; color: #666; font-size: 14px; line-height: 1.8;">
          <li>Click the button above or go to the portal URL</li>
          <li>Sign in with your provided credentials</li>
          <li>Change your password to something secure and memorable</li>
        </ol>
      </div>

      <!-- Support -->
      <div style="text-align: center; margin-top: 40px; padding-top: 30px; border-top: 1px solid #e5e5e5;">
        <p style="margin: 0 0 10px 0; color: #999; font-size: 14px;">Need help getting started?</p>
        <p style="margin: 0; color: #666; font-size: 14px;">
          Contact our support team at 
          <a href="mailto:support@casemover.com" style="color: #667eea; text-decoration: none;">support@casemover.com</a>
        </p>
      </div>
    </div>

    <!-- Footer -->
    <div style="background-color: #f8f9fa; padding: 20px 30px; text-align: center; border-top: 1px solid #e5e5e5;">
      <p style="margin: 0 0 5px 0; color: #999; font-size: 12px;">© 2024 CaseMover. All rights reserved.</p>
      <p style="margin: 0; color: #999; font-size: 12px;">
        This email contains confidential information. If you received this in error, please delete it.
      </p>
    </div>
  </div>
</body>
</html>`;

    const text = `
Welcome to CaseMover Portal!

Dear ${data.contactName},

Your secure portal account for ${data.practiceName} has been created.

YOUR LOGIN CREDENTIALS:
========================
Portal URL: ${baseUrl}
Email: ${data.loginEmail}
Temporary Password: ${data.temporaryPassword}

IMPORTANT:
- You must change your password on first login
- This temporary password expires in ${data.expiresIn || '72 hours'}
- Do not share these credentials with anyone

To get started, visit ${baseUrl}/auth/signin

Need help? Contact support@casemover.com

© 2024 CaseMover. All rights reserved.
`;

    return {
      to: data.contactEmail,
      subject: `${data.practiceName} invited you on behalf of CaseMover`,
      html,
      text
    };
  }

  static generatePasswordChangedEmail(email: string, name: string): EmailTemplate {
    const html = `
<!DOCTYPE html>
<html>
<body style="font-family: Arial, sans-serif;">
  <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
    <h2>Password Changed Successfully</h2>
    <p>Dear ${name},</p>
    <p>Your CaseMover account password has been changed successfully.</p>
    <p>If you did not make this change, please contact support immediately.</p>
    <p>Best regards,<br>The CaseMover Team</p>
  </div>
</body>
</html>`;

    return {
      to: email,
      subject: 'Your CaseMover Password Has Been Changed',
      html
    };
  }

  // Escape text placed into an email's HTML (names and addresses come from user records).
  private static escapeHtml(value: string): string {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Sent when an admin resets a portal user's password. The temporary password goes ONLY to
  // the user (it is never shown to the admin or returned by the API).
  static generateAdminPasswordResetEmail(data: {
    name: string;
    email: string;
    temporaryPassword: string;
    expiresInHours: number;
  }): EmailTemplate {
    const baseUrl = this.getBaseUrl();
    const signInUrl = `${baseUrl}/auth/signin`;
    const name = this.escapeHtml(data.name || data.email.split('@')[0]);
    const email = this.escapeHtml(data.email);
    const tempPw = this.escapeHtml(data.temporaryPassword);
    const hours = `${data.expiresInHours} hours`;

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your CaseMover password was reset</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f5f5f5;">
  <div style="max-width: 600px; margin: 40px auto; background-color: white; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
    <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 32px 30px; text-align: center;">
      <h1 style="margin: 0; color: white; font-size: 24px; font-weight: 600;">Your password was reset</h1>
    </div>
    <div style="padding: 32px 30px;">
      <p style="margin: 0 0 16px 0; color: #333; font-size: 16px;">Dear ${name},</p>
      <p style="margin: 0 0 16px 0; color: #555; font-size: 15px; line-height: 1.6;">
        A CaseMover administrator reset the password for your account. Your previous password no longer works,
        and you have been signed out of the portal.
      </p>
      <div style="background-color: #f8f9fa; padding: 20px; border-radius: 6px; margin: 24px 0; border-left: 4px solid #667eea;">
        <table style="width: 100%; border-collapse: collapse;">
          <tr>
            <td style="padding: 6px 0; color: #666; font-size: 14px;">Account email:</td>
            <td style="padding: 6px 0; font-size: 14px; font-weight: 600; color: #333;">${email}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: #666; font-size: 14px;">Temporary password:</td>
            <td style="padding: 6px 0; font-size: 15px; font-weight: 600; color: #333; font-family: monospace;">${tempPw}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: #666; font-size: 14px;">Expires in:</td>
            <td style="padding: 6px 0; font-size: 14px; font-weight: 600; color: #333;">${hours}</td>
          </tr>
        </table>
      </div>
      <p style="margin: 0 0 24px 0; color: #555; font-size: 15px; line-height: 1.6;">
        Sign in to the CaseMover portal with the temporary password. You will be asked to choose a new password
        straight away. The Chrome extension will accept your new password once you have set it in the portal.
      </p>
      <div style="text-align: center; margin: 32px 0;">
        <a href="${signInUrl}" style="display: inline-block; padding: 14px 32px; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; text-decoration: none; border-radius: 6px; font-size: 16px; font-weight: 600;">Sign In</a>
      </div>
      <div style="background-color: #fff3cd; padding: 16px 20px; border-radius: 6px; margin: 24px 0; border-left: 4px solid #ffc107;">
        <p style="margin: 0; color: #856404; font-size: 14px; line-height: 1.6;">
          Didn't expect this? Contact your administrator or support@casemover.com. Never share this password with anyone.
        </p>
      </div>
    </div>
    <div style="background-color: #f8f9fa; padding: 16px 30px; text-align: center; border-top: 1px solid #e5e5e5;">
      <p style="margin: 0; color: #999; font-size: 12px;">This is an automated security email. Please do not reply to this message.</p>
    </div>
  </div>
</body>
</html>`;

    const text = `Your CaseMover password was reset

Dear ${data.name || data.email.split('@')[0]},

A CaseMover administrator reset the password for your account. Your previous password no longer works, and you have been signed out of the portal.

Account email: ${data.email}
Temporary password: ${data.temporaryPassword}
Expires in: ${hours}

Sign in at ${signInUrl} with the temporary password. You will be asked to choose a new password straight away. The Chrome extension will accept your new password once you have set it in the portal.

Didn't expect this? Contact your administrator or support@casemover.com. Never share this password with anyone.
`;

    return {
      to: data.email,
      subject: 'Your CaseMover password was reset',
      html,
      text
    };
  }

  static generateWelcomeEmail(email: string, name: string, practiceName: string): EmailTemplate {
    const html = `
<!DOCTYPE html>
<html>
<body style="font-family: Arial, sans-serif;">
  <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
    <h2>Welcome to CaseMover!</h2>
    <p>Dear ${name},</p>
    <p>Your account for ${practiceName} is now fully activated.</p>
    <p>You can now access all features of the CaseMover platform.</p>
    <h3>Getting Started:</h3>
    <ul>
      <li>Configure your Monday.com integration</li>
      <li>Add team members to your practice</li>
      <li>Start managing cases and documents</li>
    </ul>
    <p>If you need any assistance, don't hesitate to reach out to our support team.</p>
    <p>Best regards,<br>The CaseMover Team</p>
  </div>
</body>
</html>`;

    return {
      to: email,
      subject: `Welcome to CaseMover - ${practiceName}`,
      html
    };
  }

  static generateReactivationEmail(data: ReactivationEmailData): EmailTemplate {
    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your CaseMover Account Has Been Reactivated</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f5f5f5;">
  <div style="max-width: 600px; margin: 40px auto; background-color: white; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
    <!-- Header -->
    <div style="background: linear-gradient(135deg, #10b981 0%, #059669 100%); padding: 40px 30px; text-align: center;">
      <h1 style="margin: 0; color: white; font-size: 28px; font-weight: 600;">Account Reactivated!</h1>
    </div>

    <!-- Content -->
    <div style="padding: 40px 30px;">
      <p style="margin: 0 0 20px 0; color: #333; font-size: 16px;">Dear ${data.practiceName} Administrator,</p>
      
      <p style="margin: 0 0 30px 0; color: #666; font-size: 15px; line-height: 1.6;">
        Great news! Your CaseMover account has been <strong style="color: #10b981;">successfully reactivated</strong>. 
        You can now sign in to the portal and continue managing your cases and patient information.
      </p>

      <!-- Success Box -->
      <div style="background-color: #ecfdf5; padding: 25px; border-radius: 6px; margin: 30px 0; border-left: 4px solid #10b981;">
        <h3 style="margin: 0 0 15px 0; color: #065f46; font-size: 18px;">✅ Your Account is Active</h3>
        <p style="margin: 0; color: #047857; font-size: 14px; line-height: 1.6;">
          All your data, settings, and configurations have been preserved and are ready for use. 
          Simply sign in with your existing credentials to continue where you left off.
        </p>
      </div>

      <!-- CTA Button -->
      <div style="text-align: center; margin: 40px 0;">
        <a href="${data.portalUrl}/auth/signin" 
           style="display: inline-block; padding: 14px 32px; background: linear-gradient(135deg, #10b981 0%, #059669 100%); color: white; text-decoration: none; border-radius: 6px; font-size: 16px; font-weight: 600; box-shadow: 0 4px 6px rgba(50,50,93,0.11), 0 1px 3px rgba(0,0,0,0.08);">
          Sign In to Your Account
        </a>
      </div>

      <!-- Access Details -->
      <div style="background-color: #f8f9fa; padding: 20px; border-radius: 6px; margin: 30px 0;">
        <h4 style="margin: 0 0 12px 0; color: #333; font-size: 16px;">Portal Access Details:</h4>
        <table style="width: 100%; border-collapse: collapse;">
          <tr>
            <td style="padding: 8px 0; color: #666; font-size: 14px;">Portal URL:</td>
            <td style="padding: 8px 0; font-size: 14px;">
              <a href="${data.portalUrl}" style="color: #10b981; text-decoration: none;">${data.portalUrl}</a>
            </td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #666; font-size: 14px;">Login Email:</td>
            <td style="padding: 8px 0; font-size: 14px; color: #333;">${data.contactEmail}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #666; font-size: 14px;">Password:</td>
            <td style="padding: 8px 0; font-size: 14px; color: #666; font-style: italic;">Use your existing password</td>
          </tr>
        </table>
      </div>

      <!-- Support -->
      <div style="text-align: center; margin-top: 40px; padding-top: 30px; border-top: 1px solid #e5e5e5;">
        <p style="margin: 0 0 10px 0; color: #999; font-size: 14px;">Need assistance?</p>
        <p style="margin: 0; color: #666; font-size: 14px;">
          Contact our support team at 
          <a href="mailto:support@casemover.com" style="color: #10b981; text-decoration: none;">support@casemover.com</a>
        </p>
      </div>
    </div>

    <!-- Footer -->
    <div style="background-color: #f8f9fa; padding: 20px 30px; text-align: center; border-top: 1px solid #e5e5e5;">
      <p style="margin: 0 0 5px 0; color: #999; font-size: 12px;">© 2024 CaseMover. All rights reserved.</p>
      <p style="margin: 0; color: #999; font-size: 12px;">
        This is an automated notification regarding your account status.
      </p>
    </div>
  </div>
</body>
</html>`;

    const text = `
Your CaseMover Account Has Been Reactivated!

Dear ${data.practiceName} Administrator,

Great news! Your CaseMover account has been successfully reactivated.

You can now sign in to the portal and continue managing your cases and patient information.

PORTAL ACCESS DETAILS:
======================
Portal URL: ${data.portalUrl}
Login Email: ${data.contactEmail}
Password: Use your existing password

To sign in, visit: ${data.portalUrl}/auth/signin

All your data, settings, and configurations have been preserved and are ready for use.

Need assistance? Contact support@casemover.com

© 2024 CaseMover. All rights reserved.
`;

    return {
      to: data.contactEmail,
      subject: 'Your CaseMover Account Has Been Reactivated',
      html,
      text
    };
  }

  static generatePasswordResetEmail(data: PasswordResetEmailData): EmailTemplate {
    const baseUrl = this.getBaseUrl();
    const resetUrl = `${baseUrl}/auth/reset-password?token=${data.resetToken}`;

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Reset Your CaseMover Password</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f5f5f5;">
  <div style="max-width: 600px; margin: 40px auto; background-color: white; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
    <!-- Header -->
    <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 40px 30px; text-align: center;">
      <h1 style="margin: 0; color: white; font-size: 28px; font-weight: 600;">Reset Your Password</h1>
    </div>

    <!-- Content -->
    <div style="padding: 40px 30px;">
      <p style="margin: 0 0 20px 0; color: #333; font-size: 16px;">Dear ${data.name},</p>

      <p style="margin: 0 0 30px 0; color: #666; font-size: 15px; line-height: 1.6;">
        We received a request to reset your CaseMover account password. If you made this request,
        click the button below to create a new password. If you didn't request this, you can safely ignore this email.
      </p>

      <!-- Info Box -->
      <div style="background-color: #f8f9fa; padding: 25px; border-radius: 6px; margin: 30px 0; border-left: 4px solid #667eea;">
        <h3 style="margin: 0 0 15px 0; color: #333; font-size: 18px;">Password Reset Details:</h3>
        <table style="width: 100%; border-collapse: collapse;">
          <tr>
            <td style="padding: 8px 0; color: #666; font-size: 14px;">Account Email:</td>
            <td style="padding: 8px 0; font-size: 14px; font-weight: 600; color: #333;">${data.email}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #666; font-size: 14px;">Valid For:</td>
            <td style="padding: 8px 0; font-size: 14px; font-weight: 600; color: #333;">${data.expiresIn}</td>
          </tr>
        </table>
      </div>

      <!-- CTA Button -->
      <div style="text-align: center; margin: 40px 0;">
        <a href="${resetUrl}"
           style="display: inline-block; padding: 14px 32px; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; text-decoration: none; border-radius: 6px; font-size: 16px; font-weight: 600; box-shadow: 0 4px 6px rgba(50,50,93,0.11), 0 1px 3px rgba(0,0,0,0.08);">
          Reset My Password
        </a>
      </div>

      <!-- Alternative Link -->
      <div style="background-color: #f8f9fa; padding: 20px; border-radius: 6px; margin: 30px 0;">
        <p style="margin: 0 0 10px 0; color: #666; font-size: 14px;">If the button doesn't work, copy and paste this link into your browser:</p>
        <p style="margin: 0; color: #667eea; font-size: 13px; word-break: break-all; font-family: monospace;">
          ${resetUrl}
        </p>
      </div>

      <!-- Security Warning -->
      <div style="background-color: #fff3cd; padding: 20px; border-radius: 6px; margin: 30px 0; border-left: 4px solid #ffc107;">
        <h4 style="margin: 0 0 12px 0; color: #856404; font-size: 16px;">⚠️ Security Notice:</h4>
        <ul style="margin: 0; padding-left: 20px; color: #856404; font-size: 14px; line-height: 1.6;">
          <li>This link will expire in ${data.expiresIn}</li>
          <li>If you didn't request this reset, please ignore this email</li>
          <li>Never share this link with anyone</li>
          <li>CaseMover will never ask for your password via email</li>
        </ul>
      </div>

      <!-- Support -->
      <div style="text-align: center; margin-top: 40px; padding-top: 30px; border-top: 1px solid #e5e5e5;">
        <p style="margin: 0 0 10px 0; color: #999; font-size: 14px;">Having trouble or didn't request this?</p>
        <p style="margin: 0; color: #666; font-size: 14px;">
          Contact our support team at
          <a href="mailto:support@casemover.com" style="color: #667eea; text-decoration: none;">support@casemover.com</a>
        </p>
      </div>
    </div>

    <!-- Footer -->
    <div style="background-color: #f8f9fa; padding: 20px 30px; text-align: center; border-top: 1px solid #e5e5e5;">
      <p style="margin: 0 0 5px 0; color: #999; font-size: 12px;">© 2024 CaseMover. All rights reserved.</p>
      <p style="margin: 0; color: #999; font-size: 12px;">
        This is an automated security email. Please do not reply to this message.
      </p>
    </div>
  </div>
</body>
</html>`;

    const text = `
Reset Your CaseMover Password

Dear ${data.name},

We received a request to reset your CaseMover account password.

ACCOUNT DETAILS:
================
Email: ${data.email}
Reset link valid for: ${data.expiresIn}

To reset your password, click this link or copy it to your browser:
${resetUrl}

SECURITY NOTICE:
- This link will expire in ${data.expiresIn}
- If you didn't request this reset, please ignore this email
- Never share this link with anyone
- CaseMover will never ask for your password via email

Having trouble? Contact support@casemover.com

© 2024 CaseMover. All rights reserved.
This is an automated security email.
`;

    return {
      to: data.email,
      subject: 'Reset Your CaseMover Password',
      html,
      text
    };
  }

  static generateScheduledReportEmail(data: {
    recipientEmail: string;
    reportName: string;
    clientName: string;
    description: string;
    runDate: string;
    rowCount: number;
    csvContent: string;
    csvFilename: string;
  }): EmailTemplate {
    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Scheduled Report: ${data.reportName}</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f5f5f5;">
  <div style="max-width: 600px; margin: 40px auto; background-color: white; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
    <div style="background: linear-gradient(135deg, #7c3aed 0%, #5b21b6 100%); padding: 40px 30px; text-align: center;">
      <h1 style="margin: 0; color: white; font-size: 24px; font-weight: 600;">Scheduled Report</h1>
      <p style="margin: 10px 0 0 0; color: rgba(255,255,255,0.9); font-size: 16px;">${data.reportName}</p>
    </div>

    <div style="padding: 40px 30px;">
      <div style="background-color: #f8f9fa; padding: 25px; border-radius: 6px; margin: 0 0 30px 0; border-left: 4px solid #7c3aed;">
        <table style="width: 100%; border-collapse: collapse;">
          <tr>
            <td style="padding: 8px 0; color: #666; font-size: 14px;">Client:</td>
            <td style="padding: 8px 0; font-size: 14px; font-weight: 600; color: #333;">${data.clientName}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #666; font-size: 14px;">Report:</td>
            <td style="padding: 8px 0; font-size: 14px; font-weight: 600; color: #333;">${data.reportName}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #666; font-size: 14px;">Run Date:</td>
            <td style="padding: 8px 0; font-size: 14px; color: #333;">${data.runDate}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #666; font-size: 14px;">Records:</td>
            <td style="padding: 8px 0; font-size: 14px; color: #333;">${data.rowCount} rows</td>
          </tr>
        </table>
      </div>

      ${data.description ? `<p style="margin: 0 0 20px 0; color: #666; font-size: 14px;">${data.description}</p>` : ''}

      <div style="background-color: #ecfdf5; padding: 20px; border-radius: 6px; margin: 20px 0; border-left: 4px solid #10b981;">
        <p style="margin: 0; color: #065f46; font-size: 14px;">
          The CSV report file is attached to this email.
        </p>
      </div>

      <div style="text-align: center; margin-top: 40px; padding-top: 30px; border-top: 1px solid #e5e5e5;">
        <p style="margin: 0; color: #999; font-size: 12px;">This is an automated scheduled report from CaseMover.</p>
      </div>
    </div>

    <div style="background-color: #f8f9fa; padding: 20px 30px; text-align: center; border-top: 1px solid #e5e5e5;">
      <p style="margin: 0; color: #999; font-size: 12px;">CaseMover. All rights reserved.</p>
    </div>
  </div>
</body>
</html>`;

    const text = `Scheduled Report: ${data.reportName}

Client: ${data.clientName}
Run Date: ${data.runDate}
Records: ${data.rowCount} rows
${data.description ? `\nDescription: ${data.description}` : ''}

The CSV report file is attached to this email.

This is an automated scheduled report from CaseMover.
`;

    // Convert CSV to base64 for attachment
    const csvBase64 = Buffer.from(data.csvContent, 'utf-8').toString('base64');

    return {
      to: data.recipientEmail,
      subject: `Scheduled Report: ${data.reportName} - ${data.runDate}`,
      html,
      text,
      attachments: [{
        name: data.csvFilename,
        content: csvBase64,
      }],
    };
  }
}