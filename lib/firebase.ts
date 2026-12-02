import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  RecaptchaVerifier, 
  signInWithPhoneNumber, 
  ConfirmationResult,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  PhoneAuthProvider,
  linkWithCredential,
  multiFactor,
  PhoneMultiFactorGenerator,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider
} from 'firebase/auth';
import { getFirestore, doc, setDoc, getDoc, updateDoc, serverTimestamp } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID
};

// Check if all required environment variables are set
const requiredEnvVars = [
  'NEXT_PUBLIC_FIREBASE_API_KEY',
  'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN',
  'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
  'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET',
  'NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID',
  'NEXT_PUBLIC_FIREBASE_APP_ID'
];

const missingVars = requiredEnvVars.filter(varName => !process.env[varName]);

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);


declare global {
  interface Window {
    recaptchaVerifier: RecaptchaVerifier;
    confirmationResult: ConfirmationResult;
    phoneVerificationId: string;
  }
}

export const setupRecaptcha = async (containerId: string) => {
  // Clear existing verifier if any
  if (window.recaptchaVerifier) {
    try {
      window.recaptchaVerifier.clear();
    } catch (e) {
      // Ignore clear errors
    }
    window.recaptchaVerifier = null as any;
  }

  window.recaptchaVerifier = new RecaptchaVerifier(auth, containerId, {
    size: 'invisible',
    callback: () => {
      console.log('reCAPTCHA verified');
    },
    'expired-callback': () => {
      console.log('reCAPTCHA expired');
    }
  });

  // Render the recaptcha widget
  try {
    await window.recaptchaVerifier.render();
    console.log('reCAPTCHA rendered successfully');
  } catch (error) {
    console.error('reCAPTCHA render error:', error);
    throw error;
  }
};

export const sendOTP = async (phoneNumber: string) => {
  try {
    // Ensure phone number is in E.164 format
    if (!phoneNumber.startsWith('+')) {
      if (process.env.NODE_ENV === 'development') {
      }
      return { success: false, error: 'Please include country code' };
    }

    const appVerifier = window.recaptchaVerifier;
    const confirmationResult = await signInWithPhoneNumber(auth, phoneNumber, appVerifier);
    window.confirmationResult = confirmationResult;
    return { success: true };
  } catch (error: any) {
    
    // Provide more specific error messages
    let errorMessage = 'Failed to send OTP. ';
    if (error.code === 'auth/invalid-phone-number') {
      errorMessage += 'Invalid phone number format.';
    } else if (error.code === 'auth/missing-phone-number') {
      errorMessage += 'Phone number is required.';
    } else if (error.code === 'auth/quota-exceeded') {
      errorMessage += 'SMS quota exceeded. Please try again later.';
    } else if (error.code === 'auth/captcha-check-failed') {
      errorMessage += 'Captcha verification failed. Please refresh and try again.';
    } else if (error.code === 'auth/too-many-requests') {
      errorMessage += 'Too many requests. Please try again later.';
    } else {
      errorMessage += error.message || 'Please try again.';
    }
    
    return { success: false, error: errorMessage };
  }
};

export const verifyOTP = async (otp: string) => {
  try {
    const result = await window.confirmationResult.confirm(otp);
    return { success: true, user: result.user };
  } catch (error) {
    return { success: false, error };
  }
};

// Email/Password Authentication Functions
export const signInWithEmail = async (email: string, password: string) => {
  try {
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    return { success: true, user: userCredential.user, requires2FA: false };
  } catch (error: any) {
    let errorMessage = 'Failed to sign in. ';
    if (error.code === 'auth/user-not-found') {
      errorMessage = 'No account found with this email.';
    } else if (error.code === 'auth/wrong-password') {
      errorMessage = 'Incorrect password.';
    } else if (error.code === 'auth/invalid-email') {
      errorMessage = 'Invalid email address.';
    } else if (error.code === 'auth/user-disabled') {
      errorMessage = 'Your account has been disabled. Please contact admin to reactivate your account.';
    } else if (error.code === 'auth/too-many-requests') {
      errorMessage = 'Too many failed attempts. Please try again later.';
    }
    return { success: false, error: errorMessage };
  }
};

export const resetPassword = async (email: string) => {
  try {
    await sendPasswordResetEmail(auth, email);
    return { success: true };
  } catch (error: any) {
    let errorMessage = 'Failed to send password reset email. ';
    if (error.code === 'auth/user-not-found') {
      errorMessage = 'No account found with this email.';
    } else if (error.code === 'auth/invalid-email') {
      errorMessage = 'Invalid email address.';
    }
    return { success: false, error: errorMessage };
  }
};

// 2FA Setup for existing user
export const setupPhoneFor2FA = async (phoneNumber: string) => {
  try {
    const user = auth.currentUser;
    if (!user) throw new Error('No user logged in');

    // Send verification code to phone
    const appVerifier = window.recaptchaVerifier;
    const provider = new PhoneAuthProvider(auth);
    const verificationId = await provider.verifyPhoneNumber(phoneNumber, appVerifier);
    
    // Store verification ID for later use
    window.phoneVerificationId = verificationId;
    return { success: true, verificationId };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
};

export const verifyPhoneFor2FA = async (otp: string) => {
  try {
    const credential = PhoneAuthProvider.credential(window.phoneVerificationId, otp);
    const user = auth.currentUser;
    if (!user) throw new Error('No user logged in');
    
    // Link phone number to existing account
    await linkWithCredential(user, credential);
    
    // Enable multi-factor authentication
    const multiFactorUser = multiFactor(user);
    const assertion = PhoneMultiFactorGenerator.assertion(credential);
    await multiFactorUser.enroll(assertion, 'Phone Number');
    
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
};

// Firestore User Management Functions
export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: 'attorney' | 'medical' | 'case_manager' | 'funding';
  organization: string;
  phoneNumber?: string;
  has2FA: boolean;
  createdAt: any;
  updatedAt: any;
}

export const createUserProfile = async (
  uid: string, 
  email: string, 
  displayName: string, 
  role: string, 
  organization: string
) => {
  try {
    // Check if Firestore is initialized
    if (!db) {
      throw new Error('Firestore is not initialized');
    }

    
    const userRef = doc(db, 'users', uid);
    const userData: UserProfile = {
      uid,
      email,
      displayName,
      role: role as UserProfile['role'],
      organization,
      has2FA: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    
    await setDoc(userRef, userData);
    return { success: true, data: userData };
  } catch (error: any) {
    
    // Provide more specific error messages
    let errorMessage = 'Failed to save profile: ';
    if (error.code === 'permission-denied') {
      errorMessage += 'Firestore permission denied. Please check security rules.';
    } else if (error.code === 'unavailable') {
      errorMessage += 'Firestore service unavailable. Please check if Firestore is enabled in Firebase Console.';
    } else if (error.message?.includes('not initialized')) {
      errorMessage += 'Firestore is not properly initialized.';
    } else {
      errorMessage += error.message || 'Unknown error';
    }
    
    return { success: false, error: errorMessage };
  }
};

export const getUserProfile = async (uid: string) => {
  try {
    const userRef = doc(db, 'users', uid);
    const userSnap = await getDoc(userRef);
    
    if (userSnap.exists()) {
      return { success: true, data: userSnap.data() as UserProfile };
    } else {
      return { success: false, error: 'User profile not found' };
    }
  } catch (error: any) {
    return { success: false, error: error.message };
  }
};

export const updateUserProfile = async (uid: string, updates: Partial<UserProfile>) => {
  try {
    const userRef = doc(db, 'users', uid);
    await updateDoc(userRef, {
      ...updates,
      updatedAt: serverTimestamp()
    });
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
};

// Change password function
export const changePassword = async (currentPassword: string, newPassword: string) => {
  try {
    const user = auth.currentUser;
    if (!user || !user.email) {
      return { success: false, error: 'No user logged in' };
    }

    // Re-authenticate user with current password
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    
    try {
      await reauthenticateWithCredential(user, credential);
    } catch (reauthError: any) {
      if (reauthError.code === 'auth/wrong-password' || reauthError.code === 'auth/invalid-credential') {
        return { success: false, error: 'Current password is incorrect' };
      }
      return { success: false, error: 'Authentication failed. Please try again.' };
    }

    // Update password
    await updatePassword(user, newPassword);
    
    return { success: true };
  } catch (error: any) {
    
    // Handle specific error cases
    if (error.code === 'auth/weak-password') {
      return { success: false, error: 'New password is too weak. Please use at least 6 characters.' };
    } else if (error.code === 'auth/requires-recent-login') {
      return { success: false, error: 'Please sign out and sign back in before changing your password.' };
    }
    
    return { success: false, error: error.message || 'Failed to change password' };
  }
};