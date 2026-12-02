// Company-admin invitation email (shared by the company invite route and the
// company admin assign/change route so both send the identical message).

export interface CompanyInvitationEmailData {
  companyName: string;
  adminName: string;
  adminEmail: string;
  clientName: string;
  temporaryPassword: string;
}

export function generateCompanyInvitationEmailHTML(data: CompanyInvitationEmailData) {
  const baseUrl = 'https://www.casemovers.com';
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Company Admin Invitation - CaseMover</title>
</head>
<body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f5f5f5;">
  <div style="max-width: 600px; margin: 40px auto; background-color: white; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
    <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 40px 30px; text-align: center;">
      <h1 style="margin: 0; color: white; font-size: 28px;">Welcome to CaseMover</h1>
      <p style="margin: 10px 0 0 0; color: rgba(255,255,255,0.9); font-size: 16px;">Company Administrator Invitation</p>
    </div>
    <div style="padding: 40px 30px;">
      <p style="margin: 0 0 20px 0; color: #333; font-size: 16px;">Dear ${data.adminName},</p>
      <p style="margin: 0 0 30px 0; color: #666; font-size: 15px; line-height: 1.6;">
        You have been invited to manage <strong>${data.companyName}</strong>'s access to <strong>${data.clientName}</strong>'s CaseMover portal.
      </p>
      <div style="background-color: #f8f9fa; padding: 25px; border-radius: 6px; margin: 30px 0; border-left: 4px solid #667eea;">
        <h3 style="margin: 0 0 20px 0; color: #333; font-size: 18px;">Your Credentials:</h3>
        <table style="width: 100%;">
          <tr>
            <td style="padding: 8px 0; color: #666;">Email:</td>
            <td style="padding: 8px 0; font-weight: 600;">${data.adminEmail}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #666;">Password:</td>
            <td style="padding: 8px 0; font-family: monospace; font-weight: 600;">${data.temporaryPassword}</td>
          </tr>
        </table>
      </div>
      <div style="text-align: center; margin: 40px 0;">
        <a href="${baseUrl}/auth/signin" style="display: inline-block; padding: 14px 32px; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; text-decoration: none; border-radius: 6px; font-size: 16px; font-weight: 600;">Sign In Now</a>
      </div>
    </div>
  </div>
</body>
</html>`;
}

export function generateCompanyInvitationEmailText(data: CompanyInvitationEmailData) {
  return `
Welcome to CaseMover

Dear ${data.adminName},

You have been invited to manage ${data.companyName}'s access to ${data.clientName}'s CaseMover portal.

YOUR CREDENTIALS:
Email: ${data.adminEmail}
Password: ${data.temporaryPassword}

Sign in at: https://www.casemovers.com/auth/signin

© 2024 CaseMover
`;
}
