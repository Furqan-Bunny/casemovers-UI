# Admin Invitation System - 2-Day Implementation Plan

## Project Overview
Building a complete invitation system that allows admins to invite medical practices to the CaseMover platform. The system auto-creates accounts, sends credentials via email, and manages the onboarding process.

---

## DAY 1: Backend Foundation & Core Features

### Morning Session (4 hours)

#### 1. Firebase Setup & Configuration (1 hour)
**What we're doing:** Setting up Firebase services we'll use

**Steps:**
1. **Install Firebase Admin SDK**
   ```bash
   npm install firebase-admin
   ```

2. **Create Firebase Admin Configuration File**
   - Location: `lib/firebase-admin.ts`
   - Purpose: Server-side Firebase operations
   - What it does: Allows our app to create users and manage data

3. **Set up Firestore Collections Structure**
   - Create these collections in Firebase Console:
     - `invitations` - Stores invitation details
     - `medicalPractices` - Stores practice information
     - `practiceUsers` - Stores user profiles
     - `auditLogs` - Tracks all activities

4. **Configure Firebase Security Rules**
   - Location: Create `firestore.rules` file
   - Purpose: Control who can read/write data
   - Basic rule: Only admins can create invitations

#### 2. Create Invitation API Endpoint (1.5 hours)
**What we're doing:** Building the main API that creates invitations

**File to create:** `app/api/admin/invitations/create/route.ts`

**This endpoint will:**
1. Check if the person making request is an admin
2. Generate a unique email like `clinicname@casemover.com`
3. Create a temporary password
4. Create Firebase Auth account
5. Save invitation details to database
6. Return success/error message

**Key features:**
- Auto-generates secure credentials
- Creates all necessary database records
- Prepares everything for the client

#### 3. Email Service Integration (1 hour)
**What we're doing:** Setting up email sending capability

**Steps:**
1. **Install Resend (email service)**
   ```bash
   npm install resend
   ```

2. **Create Email Service File**
   - Location: `lib/email-service.ts`
   - Purpose: Send invitation emails

3. **Create Email Templates**
   - Welcome email with credentials
   - Password change reminder
   - Account activated confirmation

4. **Add Environment Variables in Vercel:**
   - `EMAIL_API_KEY` - From Resend dashboard
   - `EMAIL_FROM` - Your sending email address

#### 4. Admin Dashboard - Invitation Form UI (30 minutes)
**What we're doing:** Creating the form where admins enter practice details

**File to create:** `components/admin/invitation-form.tsx`

**Form fields:**
- Practice Name (text input)
- Contact Person Name (text input)
- Contact Email (email input)
- Practice Type (dropdown: Clinic, Hospital, etc.)
- Send Invitation button

### Afternoon Session (4 hours)

#### 5. List Invitations API & UI (1 hour)
**What we're doing:** Show all sent invitations

**API File:** `app/api/admin/invitations/list/route.ts`
- Fetches all invitations from database
- Returns with status (pending, accepted, expired)

**UI File:** Update `app/dashboard/admin/invitations/page.tsx`
- Table showing all invitations
- Columns: Practice Name, Contact, Status, Date Sent
- Color coding: Green (accepted), Yellow (pending), Red (expired)

#### 6. Practice Login System (1.5 hours)
**What we're doing:** Allow invited practices to sign in

**Files to create:**
1. **Login API:** `app/api/auth/practice/login/route.ts`
   - Verifies credentials
   - Checks if first login
   - Creates session

2. **Update Login Page:** `app/auth/signin/page.tsx`
   - Add practice login option
   - Handle first-time login flow

#### 7. Password Change Flow (1 hour)
**What we're doing:** Force password change on first login

**Files to create:**
1. **Password Change Page:** `app/auth/change-password/page.tsx`
   - Form with new password fields
   - Password strength indicator
   - Confirm password validation

2. **API Endpoint:** `app/api/auth/practice/change-password/route.ts`
   - Updates password in Firebase
   - Marks account as activated
   - Removes temporary password flag

#### 8. Testing & Bug Fixes (30 minutes)
**What we're doing:** Test everything we built today

**Test scenarios:**
1. Create an invitation as admin
2. Check if email is received
3. Try logging in with credentials
4. Change password on first login
5. Verify can access dashboard

### End of Day 1 Checklist:
- [ ] Firebase is configured and working
- [ ] Admin can create invitations
- [ ] Emails are being sent with credentials
- [ ] Practices can log in with sent credentials
- [ ] Password change is required on first login
- [ ] Basic invitation list is visible to admin

---

## DAY 2: Monday.com Integration & Polish

### Morning Session (4 hours)

#### 1. Monday.com Integration Setup (1.5 hours)
**What we're doing:** Connect practices to their Monday.com workspace

**File to create:** `app/api/admin/practices/[id]/monday/route.ts`

**This will:**
1. Accept Monday.com API key from admin
2. Test the connection
3. Fetch available boards
4. Save encrypted API key
5. Mark practice as fully configured

**UI Component:** `components/admin/monday-integration-form.tsx`
- Input for API Key
- Input for Workspace ID
- Test Connection button
- List of detected boards
- Save Configuration button

#### 2. Practice Management Dashboard (1.5 hours)
**What we're doing:** Admin page to manage all practices

**Update:** `app/dashboard/admin/clients/page.tsx`

**Features:**
- List all medical practices
- Show connection status
- Monday.com integration status
- Quick actions (suspend, reactivate)
- Search and filter options

**Columns in table:**
- Practice Name
- Primary Contact
- Status (Active/Inactive)
- Monday Connected (Yes/No)
- Last Activity
- Actions (View, Edit, Configure)

#### 3. Audit Logging System (1 hour)
**What we're doing:** Track all important actions for compliance

**Create helper:** `lib/audit-logger.ts`

**Log these events:**
- Invitation created
- Practice logged in
- Password changed
- Monday.com configured
- Data accessed
- Account suspended/reactivated

**Each log includes:**
- Who did it (user ID)
- What they did (action)
- When (timestamp)
- Where from (IP address)
- What was affected (resource)

### Afternoon Session (4 hours)

#### 4. Medical Practice Dashboard Enhancement (1 hour)
**What we're doing:** Improve the dashboard practices see after login

**Update:** `app/dashboard/medical/page.tsx`

**Add these sections:**
- Welcome message with practice name
- Setup checklist (if new)
- Quick stats (if Monday connected)
- Recent activity
- Help/Support section

#### 5. HIPAA Compliance Features (1 hour)
**What we're doing:** Add required healthcare compliance

**Create:**
1. **HIPAA Agreement Modal:** `components/auth/hipaa-agreement.tsx`
   - Shows on first login
   - Must accept to continue
   - Saves acceptance timestamp

2. **Session Timeout:** `lib/session-manager.ts`
   - Auto logout after 15 minutes inactive
   - Warning before logout
   - Saves session end in audit log

#### 6. Error Handling & Validation (1 hour)
**What we're doing:** Make the system robust

**Add to all APIs:**
- Input validation (check all required fields)
- Error messages that make sense
- Try-catch blocks for safety
- Proper HTTP status codes

**Add to UI:**
- Loading states (spinners)
- Error messages (red alerts)
- Success messages (green alerts)  
- Form validation before submit

#### 7. Final Testing & Documentation (1 hour)
**What we're doing:** Ensure everything works perfectly

**Complete Test Flow:**
1. Admin creates invitation for "Test Clinic"
2. Check email arrives with credentials
3. Login with credentials
4. Change password when prompted
5. Accept HIPAA agreement
6. Land on medical dashboard
7. Admin configures Monday.com
8. Verify integration works
9. Check audit logs show all actions

**Create Quick Docs:**
- How to invite a practice (for admins)
- First login guide (for practices)
- Troubleshooting common issues

### End of Day 2 Checklist:
- [ ] Monday.com integration works
- [ ] Practice management dashboard complete
- [ ] Audit logging captures all events
- [ ] HIPAA compliance features added
- [ ] Error handling throughout
- [ ] Full system tested end-to-end
- [ ] Basic documentation created

---

## Environment Variables Needed

Add these to Vercel Dashboard → Settings → Environment Variables:

```env
# Firebase Admin (get from Firebase Console → Project Settings → Service Accounts)
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_PRIVATE_KEY=your-private-key
FIREBASE_CLIENT_EMAIL=your-service-account-email

# Firebase Client (get from Firebase Console → Project Settings → General)
NEXT_PUBLIC_FIREBASE_API_KEY=your-api-key
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your-auth-domain.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your-project-id

# Email Service (get from Resend.com dashboard)
EMAIL_API_KEY=re_xxxxxxxxxxxxx
EMAIL_FROM=noreply@yourdomain.com

# Encryption (generate a secure 32-byte key)
ENCRYPTION_KEY=your-32-byte-hex-key

# App Settings
NEXT_PUBLIC_APP_URL=https://your-app.vercel.app
SESSION_TIMEOUT=900000  # 15 minutes in milliseconds
```

---

## File Structure After Implementation

```
app/
├── api/
│   ├── admin/
│   │   ├── invitations/
│   │   │   ├── create/route.ts    ✅ Day 1
│   │   │   └── list/route.ts      ✅ Day 1
│   │   └── practices/
│   │       └── [id]/
│   │           └── monday/route.ts ✅ Day 2
│   └── auth/
│       └── practice/
│           ├── login/route.ts      ✅ Day 1
│           └── change-password/route.ts ✅ Day 1
├── auth/
│   └── change-password/
│       └── page.tsx                ✅ Day 1
├── dashboard/
│   ├── admin/
│   │   ├── invitations/
│   │   │   └── page.tsx           ✅ Day 1 (updated)
│   │   └── clients/
│   │       └── page.tsx           ✅ Day 2 (updated)
│   └── medical/
│       └── page.tsx               ✅ Day 2 (enhanced)
│
components/
├── admin/
│   ├── invitation-form.tsx        ✅ Day 1
│   └── monday-integration-form.tsx ✅ Day 2
└── auth/
    └── hipaa-agreement.tsx        ✅ Day 2
│
lib/
├── firebase-admin.ts              ✅ Day 1
├── email-service.ts               ✅ Day 1
├── audit-logger.ts                ✅ Day 2
└── session-manager.ts             ✅ Day 2
```

---

## Common Issues & Solutions

### Issue 1: Email not sending
**Solution:** Check EMAIL_API_KEY is correct in Vercel environment variables

### Issue 2: Cannot create Firebase user
**Solution:** Ensure Firebase Admin SDK credentials are properly configured

### Issue 3: Login fails after invitation
**Solution:** Check that practice user document was created in Firestore

### Issue 4: Monday.com connection fails
**Solution:** Verify API key has correct permissions in Monday.com

---

## Success Indicators

By the end of 2 days, you should be able to:
1. ✅ Invite a medical practice as an admin
2. ✅ Practice receives email with login credentials
3. ✅ Practice can sign in and change password
4. ✅ Admin can see all invitations and their status
5. ✅ Admin can configure Monday.com for each practice
6. ✅ All actions are logged for compliance
7. ✅ System enforces HIPAA requirements
8. ✅ Everything works smoothly end-to-end

---

## Next Steps (After 2 Days)

Once the core system is working, you can add:
- Bulk invitation upload (CSV file)
- Invitation expiry and resend
- Custom email templates per practice type
- Advanced Monday.com board mapping
- Two-factor authentication
- Practice user management (add more users)
- Analytics dashboard
- Automated onboarding workflows

---

## Notes for Tomorrow

When you return to this project:
1. Start by checking which day's tasks were completed
2. Run the test flow to see what's working
3. Check for any error messages in console
4. Continue from the next uncompleted task
5. Test each feature as you build it
6. Commit code after each major feature

Remember: The goal is a working system, not perfect code. Get it functional first, then improve!