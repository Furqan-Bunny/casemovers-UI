import { adminDb } from './firebase-admin';
import type { IntakeFormConfig, FormPage, Question } from '@/types/intake';

const COLLECTION_NAME = 'intakeFormConfigs';

/**
 * Get intake form config for a specific client
 */
export async function getIntakeFormConfig(
  clientId: string
): Promise<{ success: boolean; config?: IntakeFormConfig; error?: string }> {
  try {
    console.log('[getIntakeFormConfig] Fetching for clientId:', clientId);
    const docRef = adminDb.collection(COLLECTION_NAME).doc(clientId);
    const doc = await docRef.get();

    if (!doc.exists) {
      console.log('[getIntakeFormConfig] No custom config found for:', clientId);
      return { success: true, config: undefined };
    }

    const data = doc.data();
    console.log('[getIntakeFormConfig] Found config:', {
      clientId,
      hasPages: !!data?.pages,
      pagesCount: data?.pages?.length || 0,
      formName: data?.formName,
      isDefault: data?.isDefault
    });

    return {
      success: true,
      config: {
        ...data,
        id: doc.id,
        clientId: doc.id,
        createdAt: convertTimestamp(data?.createdAt),
        updatedAt: convertTimestamp(data?.updatedAt),
      } as IntakeFormConfig,
    };
  } catch (error: any) {
    console.error('Error getting intake form config:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Convert Firestore Timestamp to ISO string
 */
function convertTimestamp(timestamp: any): string | null {
  if (!timestamp) return null;
  if (typeof timestamp === 'string') return timestamp;
  if (timestamp.toDate && typeof timestamp.toDate === 'function') {
    return timestamp.toDate().toISOString();
  }
  if (timestamp._seconds) {
    return new Date(timestamp._seconds * 1000).toISOString();
  }
  return null;
}

/**
 * Get all intake form configs (for admin)
 */
export async function getAllIntakeFormConfigs(): Promise<{
  success: boolean;
  configs?: IntakeFormConfig[];
  error?: string;
}> {
  try {
    const snapshot = await adminDb.collection(COLLECTION_NAME).get();
    const configs: IntakeFormConfig[] = snapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        ...data,
        id: doc.id,
        clientId: doc.id,
        createdAt: convertTimestamp(data.createdAt),
        updatedAt: convertTimestamp(data.updatedAt),
      };
    }) as IntakeFormConfig[];

    return { success: true, configs };
  } catch (error: any) {
    console.error('Error getting all intake form configs:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Save intake form config for a client
 */
export async function saveIntakeFormConfig(
  clientId: string,
  config: Partial<IntakeFormConfig>,
  userId?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    console.log('[saveIntakeFormConfig] Saving for clientId:', clientId);
    console.log('[saveIntakeFormConfig] Config to save:', {
      formName: config.formName,
      hasPages: !!config.pages,
      pagesCount: config.pages?.length || 0,
      supportedLanguages: config.supportedLanguages,
      isDefault: config.isDefault
    });

    const docRef = adminDb.collection(COLLECTION_NAME).doc(clientId);
    const existingDoc = await docRef.get();

    const now = new Date();
    const dataToSave = {
      ...config,
      clientId,
      updatedAt: now,
      updatedBy: userId || 'system',
    };

    if (!existingDoc.exists) {
      dataToSave.createdAt = now;
      dataToSave.createdBy = userId || 'system';
    }

    await docRef.set(dataToSave, { merge: true });

    console.log('[saveIntakeFormConfig] Successfully saved config for:', clientId);
    return { success: true };
  } catch (error: any) {
    console.error('Error saving intake form config:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Delete intake form config for a client (reverts to default)
 */
export async function deleteIntakeFormConfig(
  clientId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await adminDb.collection(COLLECTION_NAME).doc(clientId).delete();
    return { success: true };
  } catch (error: any) {
    console.error('Error deleting intake form config:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Generate a unique ID for questions/pages
 */
export function generateId(): string {
  return Math.random().toString(36).substring(2, 9);
}

/**
 * Default form configuration matching current intake form
 */
export function getDefaultFormConfig(clientId: string): IntakeFormConfig {
  return {
    clientId,
    formName: 'Patient Intake Form',
    supportedLanguages: ['en'],
    defaultLanguage: 'en',
    isDefault: true,
    pages: [
      // Page 1: Injury Details
      {
        id: 'page_1',
        order: 1,
        title: { en: 'Injury Details' },
        description: { en: "Let's start with some basic information about your accident" },
        icon: 'Calendar',
        questions: [
          {
            id: 'q_accidentDate',
            type: 'date',
            order: 1,
            required: true,
            label: { en: 'What date was your accident?' },
            fieldKey: 'accidentDate',
          },
        ],
      },
      // Page 2: Personal Details
      {
        id: 'page_2',
        order: 2,
        title: { en: 'Personal Details' },
        description: { en: 'Please confirm your information' },
        icon: 'User',
        questions: [
          {
            id: 'q_firstName',
            type: 'text',
            order: 1,
            required: true,
            label: { en: 'First Name' },
            placeholder: { en: 'Enter your first name' },
            fieldKey: 'firstName',
          },
          {
            id: 'q_lastName',
            type: 'text',
            order: 2,
            required: true,
            label: { en: 'Last Name' },
            placeholder: { en: 'Enter your last name' },
            fieldKey: 'lastName',
          },
          {
            id: 'q_pregnant',
            type: 'radio',
            order: 3,
            required: true,
            label: { en: 'Are you, or could you be, PREGNANT?' },
            fieldKey: 'pregnant',
            options: [
              { id: 'opt_yes', value: 'Yes', label: { en: 'Yes' } },
              { id: 'opt_no', value: 'No', label: { en: 'No' } },
              { id: 'opt_maybe', value: 'Maybe', label: { en: 'Maybe' } },
            ],
          },
          {
            id: 'q_bloodThinner',
            type: 'radio',
            order: 4,
            required: true,
            label: { en: 'Do you take a BLOOD THINNER?' },
            description: { en: 'This can be daily aspirin or a prescribed blood thinner like warfarin, eliquis, plavix, etc.' },
            fieldKey: 'bloodThinner',
            options: [
              { id: 'opt_yes', value: 'Yes', label: { en: 'Yes' } },
              { id: 'opt_no', value: 'No', label: { en: 'No' } },
              { id: 'opt_other', value: 'Other', label: { en: 'Other' } },
            ],
          },
        ],
      },
      // Page 3: Pain Location Intro
      {
        id: 'page_3',
        order: 3,
        title: { en: 'Pain Location' },
        description: { en: 'Help us understand where you\'re experiencing pain' },
        icon: 'Activity',
        questions: [],
      },
      // Page 4: Upper Body Pain
      {
        id: 'page_4',
        order: 4,
        title: { en: 'Upper Body' },
        description: { en: 'Use the image to reference your own body and tell us where you\'re hurting since the accident.' },
        icon: 'Activity',
        questions: [
          {
            id: 'q_upperBodyPain',
            type: 'body_selector',
            order: 1,
            required: false,
            label: { en: 'Select areas where you feel pain' },
            fieldKey: 'upperBodyPain',
            bodyParts: ['Head', 'Upper Back', 'Middle Back', 'Lower Back'],
            locations: ['Right', 'Middle', 'Left', 'Generalized'],
          },
        ],
      },
      // Page 5: Arms Pain
      {
        id: 'page_5',
        order: 5,
        title: { en: 'Arms' },
        description: { en: "Tell us where you're experiencing pain in your arms" },
        icon: 'Activity',
        questions: [
          {
            id: 'q_armsPain',
            type: 'body_selector',
            order: 1,
            required: false,
            label: { en: 'Select areas where you feel pain' },
            fieldKey: 'armsPain',
            bodyParts: ['Shoulder', 'Elbow', 'Wrist', 'Hand', 'Arm, other location'],
            locations: ['Right', 'Left'],
          },
        ],
      },
      // Page 6: General & Skin Symptoms
      {
        id: 'page_6',
        order: 6,
        title: { en: 'Symptoms' },
        description: { en: 'SINCE THE ACCIDENT, have you experienced any of the following?' },
        icon: 'Stethoscope',
        questions: [
          {
            id: 'q_generalSymptoms',
            type: 'checkbox',
            order: 1,
            required: false,
            label: { en: 'General' },
            fieldKey: 'generalSymptoms',
            options: [
              { id: 'opt_1', value: 'Generalized weakness', label: { en: 'Generalized weakness' } },
              { id: 'opt_2', value: 'Chills', label: { en: 'Chills' } },
              { id: 'opt_3', value: 'Fever', label: { en: 'Fever' } },
            ],
          },
          {
            id: 'q_skinSymptoms',
            type: 'checkbox',
            order: 2,
            required: false,
            label: { en: 'Skin' },
            fieldKey: 'skinSymptoms',
            options: [
              { id: 'opt_1', value: 'Bruising', label: { en: 'Bruising' } },
              { id: 'opt_2', value: 'Rash', label: { en: 'Rash' } },
            ],
          },
        ],
      },
      // Page 7: HEENT
      {
        id: 'page_7',
        order: 7,
        title: { en: 'Head, Ears, Eyes, Nose, Throat' },
        description: { en: 'SINCE THE ACCIDENT, have you experienced any of the following?' },
        icon: 'Brain',
        questions: [
          {
            id: 'q_heentSymptoms',
            type: 'checkbox',
            order: 1,
            required: false,
            label: { en: 'HEENT Symptoms' },
            fieldKey: 'heentSymptoms',
            options: [
              { id: 'opt_1', value: 'Headache', label: { en: 'Headache' } },
              { id: 'opt_2', value: 'Changes in your vision', label: { en: 'Changes in your vision' } },
              { id: 'opt_3', value: 'Changes in smell', label: { en: 'Changes in smell' } },
              { id: 'opt_4', value: 'Changes in hearing', label: { en: 'Changes in hearing' } },
              { id: 'opt_5', value: 'Changes in your voice', label: { en: 'Changes in your voice' } },
              { id: 'opt_6', value: 'Dizziness', label: { en: 'Dizziness' } },
              { id: 'opt_7', value: 'Fainting', label: { en: 'Fainting' } },
              { id: 'opt_8', value: 'Sensitivity to Light', label: { en: 'Sensitivity to Light' } },
              { id: 'opt_9', value: 'Jaw pain', label: { en: 'Jaw pain' } },
              { id: 'opt_10', value: 'Trouble chewing', label: { en: 'Trouble chewing' } },
              { id: 'opt_11', value: 'Trouble swallowing', label: { en: 'Trouble swallowing' } },
            ],
          },
        ],
      },
      // Page 8: Heart/Lungs & GI
      {
        id: 'page_8',
        order: 8,
        title: { en: 'Symptoms, continued' },
        description: { en: 'SINCE THE ACCIDENT, have you experienced any of the following?' },
        icon: 'Heart',
        questions: [
          {
            id: 'q_heartLungSymptoms',
            type: 'checkbox',
            order: 1,
            required: false,
            label: { en: 'Heart, Chest, Lungs' },
            fieldKey: 'heartLungSymptoms',
            options: [
              { id: 'opt_1', value: 'Chest pain or pressure', label: { en: 'Chest pain or pressure' } },
              { id: 'opt_2', value: 'Cough', label: { en: 'Cough' } },
              { id: 'opt_3', value: 'Trouble breathing or changes in breathing', label: { en: 'Trouble breathing or changes in breathing' } },
              { id: 'opt_4', value: 'Palpitations', label: { en: 'Palpitations' } },
            ],
          },
          {
            id: 'q_giSymptoms',
            type: 'checkbox',
            order: 2,
            required: false,
            label: { en: 'Gastrointestinal' },
            fieldKey: 'giSymptoms',
            options: [
              { id: 'opt_1', value: 'Nausea', label: { en: 'Nausea' } },
              { id: 'opt_2', value: 'Vomiting', label: { en: 'Vomiting' } },
            ],
          },
        ],
      },
      // Page 9: Urinary/Bowel & Infectious
      {
        id: 'page_9',
        order: 9,
        title: { en: 'Symptoms, continued' },
        description: { en: 'SINCE THE ACCIDENT, have you experienced any of the following?' },
        icon: 'Shield',
        questions: [
          {
            id: 'q_urinaryBowelSymptoms',
            type: 'checkbox',
            order: 1,
            required: false,
            label: { en: 'Urinary, Bowel' },
            fieldKey: 'urinaryBowelSymptoms',
            options: [
              { id: 'opt_1', value: 'Blood in your urine or stool', label: { en: 'Blood in your urine or stool' } },
              { id: 'opt_2', value: 'Decreased urination', label: { en: 'Decreased urination' } },
            ],
          },
          {
            id: 'q_infectiousDiseaseHistory',
            type: 'checkbox',
            order: 2,
            required: false,
            label: { en: 'Infectious Disease History' },
            fieldKey: 'infectiousDiseaseHistory',
            options: [
              { id: 'opt_1', value: 'HIV', label: { en: 'HIV' } },
              { id: 'opt_2', value: 'Hepatitis', label: { en: 'Hepatitis' } },
              { id: 'opt_3', value: 'Other', label: { en: 'Other' } },
            ],
          },
        ],
      },
      // Page 10: Musculoskeletal
      {
        id: 'page_10',
        order: 10,
        title: { en: 'Musculoskeletal' },
        description: { en: 'SINCE THE ACCIDENT, have you experienced any of the following?' },
        icon: 'Bone',
        questions: [
          {
            id: 'q_musculoskeletalSymptoms',
            type: 'checkbox',
            order: 1,
            required: false,
            label: { en: 'Musculoskeletal Symptoms' },
            fieldKey: 'musculoskeletalSymptoms',
            options: [
              { id: 'opt_1', value: 'Joint stiffness', label: { en: 'Joint stiffness' } },
              { id: 'opt_2', value: 'Joint swelling or redness', label: { en: 'Joint swelling or redness' } },
              { id: 'opt_3', value: 'Reduced range of motion', label: { en: 'Reduced range of motion' } },
              { id: 'opt_4', value: 'Fracture', label: { en: 'Fracture' } },
              { id: 'opt_5', value: 'Numbness or tingling anywhere', label: { en: 'Numbness or tingling anywhere' } },
              { id: 'opt_6', value: 'Changes in arm or leg skin color or temperature', label: { en: 'Changes in arm or leg skin color or temperature' } },
              { id: 'opt_7', value: 'Reduced function or range of motion in arms or legs', label: { en: 'Reduced function or range of motion in arms or legs' } },
            ],
          },
        ],
      },
      // Page 11: Nervous System / Mood
      {
        id: 'page_11',
        order: 11,
        title: { en: 'Nervous System / Mood and Affect' },
        description: { en: 'SINCE THE ACCIDENT, have you experienced any of the following?' },
        icon: 'Brain',
        questions: [
          {
            id: 'q_nervousSystemSymptoms',
            type: 'checkbox',
            order: 1,
            required: false,
            label: { en: 'Nervous System / Mood Symptoms' },
            fieldKey: 'nervousSystemSymptoms',
            options: [
              { id: 'opt_1', value: 'New seizure activity', label: { en: 'New seizure activity' } },
              { id: 'opt_2', value: 'Changes in balance or coordination', label: { en: 'Changes in balance or coordination' } },
              { id: 'opt_3', value: 'New or worsening depression', label: { en: 'New or worsening depression' } },
              { id: 'opt_4', value: 'New or worsening anxiety', label: { en: 'New or worsening anxiety' } },
            ],
          },
        ],
      },
    ],
  };
}
