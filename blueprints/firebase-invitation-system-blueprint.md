# Firebase Client Invitation System Blueprint
## HIPAA-Compliant Medical Practice Onboarding with Direct Sign-In

---

## 🎯 Overview - Even Simpler!

Think of it like giving someone a hotel room key:
1. **Admin creates a room (account)** → Sets up everything for the guest
2. **Sends the key (credentials) via email** → Guest gets their access details
3. **Guest uses key to enter** → Signs in with provided credentials
4. **Room is ready to use** → Dashboard and features work immediately!

**NO SIGNUP NEEDED** - Everything is pre-configured!

---

## 🔥 Firebase/Firestore Database Structure

### Collections and Documents

#### 1. **invitations** Collection
```javascript
// Collection: invitations
// Document ID: Auto-generated (like: ABC123XYZ)

{
  // Invitation Details
  invitationId: "INV-2024-ABC123",
  practiceName: "RP Spine & Sports",
  practiceType: "Specialty Clinic",
  
  // Contact Information
  contactName: "Dr. Robert Peterson",
  contactEmail: "admin@rpspine.com",
  contactPhone: "(555) 123-4567",
  
  // Auto-Generated Credentials
  generatedEmail: "rpspine@casemover.com",     // System-generated login
  temporaryPassword: "Welcome2024!",            // Temporary, must change on first login
  
  // Security
  invitationToken: "secure-unique-token",
  tokenExpiresAt: Timestamp,                    // 72 hours from creation
  
  // Status Tracking
  status: "pending",                            // pending, sent, accepted, expired
  emailSentAt: Timestamp,
  firstLoginAt: Timestamp,
  
  // Metadata
  invitedBy: "admin-user-id",
  createdAt: Timestamp,
  updatedAt: Timestamp
}
```

#### 2. **medicalPractices** Collection
```javascript
// Collection: medicalPractices
// Document ID: Practice ID (like: MP-2024-XYZ789)

{
  // Basic Information
  practiceId: "MP-2024-XYZ789",
  invitationId: "INV-2024-ABC123",              // Links to invitation
  
  // Practice Details
  practiceName: "RP Spine & Sports",
  practiceType: "Specialty Clinic",
  taxId: "encrypted-tax-id",                    // Encrypted with Firebase Functions
  
  // Address (All encrypted)
  address: {
    line1: "encrypted-address",
    line2: "",
    city: "Dallas",
    state: "TX",
    zipCode: "75201",
    country: "USA"
  },
  
  // Primary Account (Auto-created)
  primaryAccount: {
    email: "rpspine@casemover.com",
    userId: "firebase-auth-uid",
    role: "practice_admin",
    mustChangePassword: true
  },
  
  // Monday.com Integration
  mondayIntegration: {
    apiKey: "encrypted-api-key",               // Added by admin after first login
    workspaceId: "",
    isConnected: false,
    boards: {
      caseManagement: "",
      appointments: "",
      scheduling: "",
      contacts: "",
      locations: ""
    },
    lastSyncAt: null
  },
  
  // Account Status
  accountStatus: "active",                     // active, suspended, inactive
  subscriptionPlan: "basic",                   // basic, premium, enterprise
  
  // Timestamps
  createdAt: Timestamp,
  updatedAt: Timestamp,
  lastActivityAt: Timestamp
}
```

#### 3. **practiceUsers** Collection
```javascript
// Collection: practiceUsers
// Document ID: User ID from Firebase Auth

{
  // User Identity
  userId: "firebase-auth-uid",
  practiceId: "MP-2024-XYZ789",
  
  // Profile
  email: "doctor@rpspine.com",
  displayName: "Dr. Robert Peterson",
  title: "Chief Medical Officer",
  photoURL: "",
  
  // Permissions
  role: "practice_admin",                      // practice_admin, manager, staff, viewer
  isPrimaryContact: true,
  permissions: {
    viewPatients: true,
    editPatients: true,
    viewReports: true,
    manageUsers: true,
    configureIntegrations: true
  },
  
  // Security
  mustChangePassword: false,
  lastPasswordChange: Timestamp,
  lastLogin: Timestamp,
  loginCount: 0,
  
  // HIPAA Compliance
  hipaaAgreementSigned: true,
  hipaaSignedAt: Timestamp,
  trainingCompleted: true,
  trainingCompletedAt: Timestamp,
  
  // Metadata
  createdAt: Timestamp,
  createdBy: "system",                         // system, admin-id, or self
  updatedAt: Timestamp
}
```

#### 4. **auditLogs** Collection
```javascript
// Collection: auditLogs
// Document ID: Auto-generated

{
  // Who, What, When, Where
  userId: "user-id",
  practiceId: "practice-id",
  action: "USER_LOGIN",                        // USER_LOGIN, DATA_ACCESS, etc.
  
  // Details
  resourceType: "patient_record",              // What type of data
  resourceId: "resource-id",                   // Specific item
  
  // Context
  ipAddress: "192.168.1.1",
  userAgent: "Mozilla/5.0...",
  location: "Dallas, TX",
  
  // Additional Data
  metadata: {
    previousValue: "",
    newValue: "",
    reason: ""
  },
  
  // Timestamp (Immutable)
  timestamp: Timestamp                         // Cannot be modified
}
```

---

## 🔄 Simplified Workflow - Direct Sign-In Approach

### The Magic: Auto-Provisioned Accounts!

```
1. Admin Invites
   ↓
2. System Creates Account Automatically
   ↓
3. Email with Login Credentials Sent
   ↓
4. Client Signs In Directly
   ↓
5. Changes Password on First Login
   ↓
6. Ready to Use!
```

### Detailed Steps:

#### **Step 1: Admin Creates Invitation**
Admin fills out:
- Practice name
- Contact person
- Contact email

System automatically:
- Creates Firebase Auth account
- Generates secure email: `practicename@casemover.com`
- Creates temporary password
- Sets up Firestore documents

#### **Step 2: Invitation Email Sent**
```
Subject: Your CaseMover Portal Account is Ready!

Dear Dr. Peterson,

Your secure portal account has been created for RP Spine & Sports.

Login Credentials:
━━━━━━━━━━━━━━━━━━━━━
Portal URL: https://portal.casemover.com
Email: rpspine@casemover.com
Temporary Password: Welcome2024!
━━━━━━━━━━━━━━━━━━━━━

Important:
• You'll be asked to change your password on first login
• This temporary password expires in 72 hours
• Keep these credentials secure

Need help? Contact support@casemover.com
```

#### **Step 3: Client Signs In**
- Goes to portal login page
- Enters provided credentials
- System detects first login
- Forces password change
- Signs HIPAA agreement
- Lands on dashboard!

---

## 🔌 Firebase Cloud Functions (API Endpoints)

### 1. **createInvitation**
```javascript
// Firebase Function: createInvitation
// Trigger: HTTPS Callable

exports.createInvitation = functions.https.onCall(async (data, context) => {
  // Check if admin
  if (!context.auth || !context.auth.token.admin) {
    throw new functions.https.HttpsError('permission-denied');
  }

  const { practiceName, contactName, contactEmail, practiceType } = data;
  
  // Generate credentials
  const generatedEmail = `${practiceName.toLowerCase().replace(/\s+/g, '')}@casemover.com`;
  const tempPassword = generateSecurePassword(); // Like: Welcome2024!
  
  // Create Firebase Auth account
  const userRecord = await admin.auth().createUser({
    email: generatedEmail,
    password: tempPassword,
    displayName: contactName
  });
  
  // Create Firestore documents
  const batch = admin.firestore().batch();
  
  // 1. Create invitation
  const invitationRef = admin.firestore().collection('invitations').doc();
  batch.set(invitationRef, {
    invitationId: `INV-${Date.now()}`,
    practiceName,
    contactName,
    contactEmail,
    generatedEmail,
    temporaryPassword: tempPassword, // Will be deleted after first login
    status: 'pending',
    createdAt: admin.firestore.FieldValue.serverTimestamp()
  });
  
  // 2. Create medical practice
  const practiceRef = admin.firestore().collection('medicalPractices').doc();
  batch.set(practiceRef, {
    practiceId: `MP-${Date.now()}`,
    practiceName,
    primaryAccount: {
      email: generatedEmail,
      userId: userRecord.uid,
      role: 'practice_admin',
      mustChangePassword: true
    },
    accountStatus: 'pending_setup',
    createdAt: admin.firestore.FieldValue.serverTimestamp()
  });
  
  // 3. Create user profile
  const userRef = admin.firestore().collection('practiceUsers').doc(userRecord.uid);
  batch.set(userRef, {
    userId: userRecord.uid,
    practiceId: practiceRef.id,
    email: generatedEmail,
    displayName: contactName,
    role: 'practice_admin',
    isPrimaryContact: true,
    mustChangePassword: true,
    createdAt: admin.firestore.FieldValue.serverTimestamp()
  });
  
  await batch.commit();
  
  // Send email with credentials
  await sendInvitationEmail(contactEmail, {
    practiceName,
    loginEmail: generatedEmail,
    tempPassword,
    portalUrl: 'https://portal.casemover.com'
  });
  
  return { success: true, message: 'Invitation sent successfully' };
});
```

### 2. **practiceSignIn**
```javascript
// Firebase Function: practiceSignIn
// Trigger: HTTPS Callable

exports.practiceSignIn = functions.https.onCall(async (data, context) => {
  const { email, password } = data;
  
  // Sign in with Firebase Auth (handled by client SDK)
  // This function handles post-signin logic
  
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated');
  }
  
  const userId = context.auth.uid;
  
  // Get user profile
  const userDoc = await admin.firestore()
    .collection('practiceUsers')
    .doc(userId)
    .get();
    
  if (!userDoc.exists) {
    throw new functions.https.HttpsError('not-found', 'User profile not found');
  }
  
  const userData = userDoc.data();
  
  // Check if password change required
  if (userData.mustChangePassword) {
    return {
      requiresPasswordChange: true,
      redirectTo: '/change-password'
    };
  }
  
  // Update last login
  await userDoc.ref.update({
    lastLogin: admin.firestore.FieldValue.serverTimestamp(),
    loginCount: admin.firestore.FieldValue.increment(1)
  });
  
  // Log the signin
  await admin.firestore().collection('auditLogs').add({
    userId,
    practiceId: userData.practiceId,
    action: 'USER_LOGIN',
    timestamp: admin.firestore.FieldValue.serverTimestamp(),
    ipAddress: context.rawRequest.ip
  });
  
  return {
    success: true,
    user: userData,
    redirectTo: '/dashboard/medical'
  };
});
```

### 3. **configureMondayIntegration**
```javascript
// Firebase Function: configureMondayIntegration
// Trigger: HTTPS Callable

exports.configureMondayIntegration = functions.https.onCall(async (data, context) => {
  // Check if admin
  if (!context.auth || !context.auth.token.admin) {
    throw new functions.https.HttpsError('permission-denied');
  }
  
  const { practiceId, apiKey, workspaceId } = data;
  
  // Encrypt API key
  const encryptedKey = await encryptSensitiveData(apiKey);
  
  // Test Monday.com connection
  const isValid = await testMondayConnection(apiKey, workspaceId);
  
  if (!isValid) {
    throw new functions.https.HttpsError('invalid-argument', 'Invalid Monday.com credentials');
  }
  
  // Fetch available boards
  const boards = await fetchMondayBoards(apiKey, workspaceId);
  
  // Update practice document
  await admin.firestore()
    .collection('medicalPractices')
    .doc(practiceId)
    .update({
      'mondayIntegration.apiKey': encryptedKey,
      'mondayIntegration.workspaceId': workspaceId,
      'mondayIntegration.isConnected': true,
      'mondayIntegration.availableBoards': boards,
      'accountStatus': 'active',
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    });
    
  // Send welcome email to practice
  await sendWelcomeEmail(practiceId);
  
  return {
    success: true,
    message: 'Monday.com integration configured successfully',
    boards
  };
});
```

---

## 🔒 Security & HIPAA Compliance with Firebase

### 1. **Firebase Security Rules**
```javascript
// firestore.rules

rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    
    // Invitations - Only admins can read/write
    match /invitations/{document} {
      allow read, write: if request.auth != null && 
        request.auth.token.admin == true;
    }
    
    // Medical Practices - Admins full access, users read own
    match /medicalPractices/{practiceId} {
      allow read: if request.auth != null && 
        (request.auth.token.admin == true || 
         resource.data.primaryAccount.userId == request.auth.uid ||
         existsInPractice(practiceId));
      allow write: if request.auth != null && 
        request.auth.token.admin == true;
    }
    
    // Practice Users - Read own, admin writes
    match /practiceUsers/{userId} {
      allow read: if request.auth != null && 
        (request.auth.uid == userId || 
         request.auth.token.admin == true);
      allow write: if request.auth != null && 
        request.auth.token.admin == true;
    }
    
    // Audit Logs - Write only, no updates or deletes
    match /auditLogs/{document} {
      allow create: if request.auth != null;
      allow read: if request.auth != null && 
        request.auth.token.admin == true;
      allow update, delete: if false; // Never allow
    }
    
    // Helper function
    function existsInPractice(practiceId) {
      return exists(/databases/$(database)/documents/practiceUsers/$(request.auth.uid)) &&
        get(/databases/$(database)/documents/practiceUsers/$(request.auth.uid)).data.practiceId == practiceId;
    }
  }
}
```

### 2. **Encryption Strategy**
```javascript
// Use Firebase Functions to encrypt sensitive data

const crypto = require('crypto');
const algorithm = 'aes-256-gcm';

// Encrypt function
async function encryptSensitiveData(text) {
  const secret = functions.config().encryption.key;
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(algorithm, Buffer.from(secret, 'hex'), iv);
  
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  
  const authTag = cipher.getAuthTag();
  
  return iv.toString('hex') + ':' + authTag.toString('hex') + ':' + encrypted;
}
```

---

## 🎯 Why Direct Sign-In is Better

### Benefits:
1. **No Signup Friction** - Users don't need to create accounts
2. **Faster Onboarding** - From email to dashboard in 2 clicks
3. **Less Confusion** - One email, clear instructions
4. **Better Security** - Admin controls account creation
5. **HIPAA Compliant** - All accounts pre-verified

### Alternative Approach (If Needed):
If you prefer a signup page, we can:
1. Send invitation with a special link
2. Link contains a token
3. User clicks link → Goes to simplified signup
4. Form is pre-filled with practice info
5. User only enters password
6. Account is created and linked

---

## 📧 Email Templates for Direct Sign-In

### Invitation Email (With Credentials)
```html
Subject: Welcome to CaseMover Portal - Your Account is Ready

<!DOCTYPE html>
<html>
<body style="font-family: Arial, sans-serif;">
  <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
    <h2>Welcome to CaseMover Portal!</h2>
    
    <p>Dear {{contactName}},</p>
    
    <p>Your secure portal account for <strong>{{practiceName}}</strong> has been created.</p>
    
    <div style="background: #f5f5f5; padding: 20px; border-radius: 5px; margin: 20px 0;">
      <h3>Your Login Credentials:</h3>
      <p><strong>Portal URL:</strong> <a href="https://portal.casemover.com">https://portal.casemover.com</a></p>
      <p><strong>Email:</strong> {{loginEmail}}</p>
      <p><strong>Temporary Password:</strong> {{tempPassword}}</p>
    </div>
    
    <div style="background: #fff3cd; padding: 15px; border-left: 4px solid #ffc107; margin: 20px 0;">
      <strong>Important:</strong>
      <ul>
        <li>You must change your password on first login</li>
        <li>This temporary password expires in 72 hours</li>
        <li>Do not share these credentials with anyone</li>
      </ul>
    </div>
    
    <p>
      <a href="https://portal.casemover.com/login" 
         style="display: inline-block; padding: 12px 24px; background: #007bff; color: white; text-decoration: none; border-radius: 5px;">
        Sign In Now
      </a>
    </p>
    
    <p>Need help? Contact us at support@casemover.com</p>
  </div>
</body>
</html>
```

### First Login - Password Change Required
```html
Subject: Action Required: Change Your CaseMover Password

Dear {{userName}},

You recently signed in to CaseMover Portal for the first time.

For security, please change your temporary password immediately:
1. Sign in with your temporary password
2. You'll be redirected to change password
3. Create a strong, unique password
4. Sign HIPAA agreement

Your account will be fully activated after these steps.

Sign in here: https://portal.casemover.com
```

---

## 🚀 Implementation Steps (Vercel + Firebase)

### Phase 1: Setup Firebase (Backend Only)
```bash
# 1. Install Firebase CLI
npm install -g firebase-tools

# 2. Initialize Firebase
firebase init

# 3. Select ONLY:
- Firestore (Database)
- Functions (Cloud Functions)
- Authentication (User Management)
# DO NOT select Hosting (using Vercel instead)

# 4. Deploy security rules
firebase deploy --only firestore:rules

# 5. Deploy functions
firebase deploy --only functions
```

### Phase 2: Vercel API Routes
Since you're using Vercel, create API routes in your Next.js app:

```javascript
// app/api/admin/invitations/send/route.ts
import { adminAuth, adminFirestore } from '@/lib/firebase-admin';

export async function POST(request: Request) {
  // Your invitation logic here
  // This runs on Vercel's servers
}
```

```javascript
// app/api/auth/practice/login/route.ts
export async function POST(request: Request) {
  // Handle practice login
  // Verify with Firebase Auth
  // Return session token
}
```

### Phase 3: Connect Vercel to Firebase
```bash
# 1. Install Firebase Admin SDK in your Next.js project
npm install firebase-admin

# 2. Add Firebase service account to Vercel environment variables
# Go to Vercel Dashboard → Settings → Environment Variables
# Add: FIREBASE_SERVICE_ACCOUNT (JSON string)

# 3. Initialize Firebase Admin in your app
# lib/firebase-admin.ts
```

### Phase 2: Create Cloud Functions
1. `createInvitation` - Creates account and sends email
2. `practiceSignIn` - Handles login logic
3. `changePassword` - Forces password change
4. `configureMondayIntegration` - Admin adds API keys

### Phase 4: Vercel + Firebase Architecture

#### Your Setup:
```
Frontend (Vercel)          Backend (Firebase)
┌─────────────────┐       ┌──────────────────┐
│  Next.js App    │ <---> │  Firebase Auth   │
│  - UI Pages     │       │  - User Accounts │
│  - API Routes   │ <---> │  Firestore DB    │
│  - Middleware   │       │  - Data Storage  │
└─────────────────┘       └──────────────────┘
        ↓                          ↓
   Vercel CDN               Cloud Functions
   (Fast Deploy)            (Background Jobs)
```

#### Vercel API Routes Structure:
```
app/
├── api/
│   ├── admin/
│   │   ├── invitations/
│   │   │   ├── send/route.ts        # Send invitation
│   │   │   └── list/route.ts        # List invitations
│   │   ├── practices/
│   │   │   ├── [id]/
│   │   │   │   ├── route.ts         # Get/Update practice
│   │   │   │   └── monday/route.ts  # Configure Monday.com
│   │   │   └── route.ts             # List practices
│   │   └── users/route.ts           # Manage users
│   └── auth/
│       ├── practice/
│       │   ├── login/route.ts       # Practice login
│       │   └── change-password/route.ts
│       └── admin/
│           └── login/route.ts        # Admin login
```

#### Environment Variables for Vercel:
```env
# Add these in Vercel Dashboard → Settings → Environment Variables

# Firebase Admin SDK
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_PRIVATE_KEY=your-private-key
FIREBASE_CLIENT_EMAIL=your-client-email

# Firebase Client SDK  
NEXT_PUBLIC_FIREBASE_API_KEY=your-api-key
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your-auth-domain
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your-project-id

# Email Service (SendGrid/Resend/Mailgun)
EMAIL_API_KEY=your-email-api-key
EMAIL_FROM=noreply@casemover.com

# Encryption
ENCRYPTION_KEY=your-32-byte-hex-key
```

### Phase 5: Email Integration
For Vercel, use Resend (recommended) or SendGrid:

```bash
# Install Resend (works great with Vercel)
npm install resend

# Or SendGrid
npm install @sendgrid/mail
```

```javascript
// lib/email.ts
import { Resend } from 'resend';

const resend = new Resend(process.env.EMAIL_API_KEY);

export async function sendInvitationEmail(to: string, data: any) {
  await resend.emails.send({
    from: 'CaseMover <noreply@casemover.com>',
    to,
    subject: 'Your CaseMover Account is Ready',
    html: generateEmailHTML(data)
  });
}
```

---

## 📊 Monitoring & Analytics

### Track with Firebase Analytics:
```javascript
// Track key events
analytics.logEvent('invitation_sent', {
  practice_name: 'RP Spine & Sports',
  invited_by: 'admin-id'
});

analytics.logEvent('first_login', {
  practice_id: 'MP-123',
  time_to_login: '2 hours'
});

analytics.logEvent('monday_connected', {
  practice_id: 'MP-123',
  boards_count: 5
});
```

---

## 🎯 Success Metrics

1. **Time to First Login**
   - Goal: Under 5 minutes from email
   - Current: Track with Firebase Analytics

2. **Password Change Completion**
   - Goal: 100% on first login
   - Current: Forced by system

3. **Monday.com Integration Rate**
   - Goal: 90% within first week
   - Current: Admin follows up

---

## 💡 Simple Explanation for Your Client

**"How the New System Works"**

It's like a hotel check-in:
1. **We create your room** (account) before you arrive
2. **Send you the key card** (login details) via email
3. **You walk straight to your room** (sign in directly)
4. **Change the lock if you want** (change password)
5. **Everything is ready!** (dashboard works immediately)

**No forms, no waiting, no confusion!**

---

This approach eliminates the signup step entirely while maintaining security and HIPAA compliance through Firebase!