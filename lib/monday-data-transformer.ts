// Monday.com Data Transformer Service
// Handles transformation of Monday.com data to portal format

import { Timestamp } from 'firebase-admin/firestore';

// Type definitions
export interface MondayItem {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
  column_values: MondayColumnValue[];
}

export interface MondayColumnValue {
  id: string;
  text: string;
  value: string;
  type: string;
  additional_info?: any;
}

export interface FieldMapping {
  mondayColumnId: string;
  portalFieldName: string;
  boardId: string;
  dataType?: string;
  isRequired?: boolean;
}

export interface CustomField {
  mondayColumnId: string;
  fieldName: string;
  boardId: string;
  fieldType?: string;
}

export interface TransformedData {
  [key: string]: any;
  _id?: string;
  _mondayItemId?: string;
  _clientId?: string;
  _boardId?: string;
  _lastSyncedAt?: any;
  _syncVersion?: number;
  customFields?: Record<string, any>;
}

export interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
  warnings: string[];
}

export interface ValidationError {
  field: string;
  message: string;
  value: any;
}

// Main transformation function
export function transformMondayItem(
  item: MondayItem,
  fieldMappings: FieldMapping[],
  customFields: CustomField[] = [],
  metadata?: {
    boardId?: string;
    clientId?: string;
    dataType?: string;
  }
): TransformedData {
  const transformed: TransformedData = {
    _mondayItemId: item.id,
    _itemName: item.name,
    _createdAt: item.created_at,
    _updatedAt: item.updated_at,
    _syncVersion: 1
  };

  // Add metadata if provided
  if (metadata) {
    if (metadata.boardId) transformed._boardId = metadata.boardId;
    if (metadata.clientId) transformed._clientId = metadata.clientId;
  }

  // Process standard field mappings
  fieldMappings.forEach(mapping => {
    const columnValue = item.column_values.find(cv => cv.id === mapping.mondayColumnId);
    if (columnValue) {
      const convertedValue = convertMondayValue(
        columnValue.value,
        columnValue.type,
        mapping.dataType || 'string',
        columnValue.text
      );
      transformed[mapping.portalFieldName] = convertedValue;
    } else if (mapping.isRequired) {
      // Set default value for required fields
      transformed[mapping.portalFieldName] = getDefaultValue(mapping.dataType || 'string');
    }
  });

  // Process custom fields
  if (customFields.length > 0) {
    const customFieldsData: Record<string, any> = {};
    
    customFields.forEach(customField => {
      const columnValue = item.column_values.find(cv => cv.id === customField.mondayColumnId);
      if (columnValue) {
        customFieldsData[customField.fieldName] = convertMondayValue(
          columnValue.value,
          columnValue.type,
          customField.fieldType || 'string',
          columnValue.text
        );
      }
    });

    if (Object.keys(customFieldsData).length > 0) {
      transformed.customFields = customFieldsData;
    }
  }

  return transformed;
}

// Convert Monday.com value to portal format
export function convertMondayValue(
  value: any,
  mondayType: string,
  portalType: string,
  textValue?: string
): any {
  // Handle null or undefined values
  if (value === null || value === undefined || value === 'null') {
    return getDefaultValue(portalType);
  }

  try {
    // Parse JSON value if it's a string
    let parsedValue = value;
    if (typeof value === 'string' && value !== '') {
      try {
        parsedValue = JSON.parse(value);
      } catch {
        parsedValue = value;
      }
    }

    // Convert based on Monday column type
    switch (mondayType) {
      case 'text':
      case 'long-text':
        return textValue || parsedValue || '';
        
      case 'numbers':
        if (portalType === 'number') {
          const num = parseFloat(parsedValue || textValue || '0');
          return isNaN(num) ? 0 : num;
        }
        return parsedValue || textValue || '';
        
      case 'date':
        if (parsedValue?.date) {
          if (portalType === 'timestamp') {
            return Timestamp.fromDate(new Date(parsedValue.date));
          }
          return parsedValue.date;
        }
        return textValue || null;
        
      case 'status':
        if (parsedValue?.label) {
          return parsedValue.label.text || parsedValue.label || textValue || '';
        }
        return textValue || '';
        
      case 'phone':
        if (parsedValue?.phone) {
          return formatPhoneNumber(parsedValue.phone, parsedValue.countryShortName);
        }
        return textValue || '';
        
      case 'email':
        if (parsedValue?.email) {
          return parsedValue.email;
        }
        return textValue || '';
        
      case 'dropdown':
        if (parsedValue?.labels && Array.isArray(parsedValue.labels)) {
          if (portalType === 'array') {
            return parsedValue.labels.map((l: any) => l.text || l);
          }
          return parsedValue.labels.map((l: any) => l.text || l).join(', ');
        }
        return textValue || '';
        
      case 'people':
        if (parsedValue?.personsAndTeams && Array.isArray(parsedValue.personsAndTeams)) {
          const names = parsedValue.personsAndTeams.map((p: any) => p.name || '');
          if (portalType === 'array') {
            return names;
          }
          return names.join(', ');
        }
        return textValue || '';
        
      case 'link':
        if (parsedValue?.url) {
          return parsedValue.url;
        }
        return textValue || '';
        
      case 'location':
        if (parsedValue?.address) {
          return parsedValue.address;
        }
        if (parsedValue?.lat && parsedValue?.lng) {
          return `${parsedValue.lat},${parsedValue.lng}`;
        }
        return textValue || '';
        
      case 'checkbox':
        if (parsedValue?.checked !== undefined) {
          return parsedValue.checked === 'true' || parsedValue.checked === true;
        }
        return false;
        
      case 'rating':
        if (parsedValue?.rating !== undefined) {
          return parseInt(parsedValue.rating) || 0;
        }
        return 0;
        
      case 'timeline':
        if (parsedValue?.from && parsedValue?.to) {
          return {
            from: parsedValue.from,
            to: parsedValue.to
          };
        }
        return null;
        
      case 'tags':
        if (parsedValue?.tag_ids && Array.isArray(parsedValue.tag_ids)) {
          return parsedValue.tag_ids;
        }
        return [];
        
      case 'file':
        if (parsedValue?.files && Array.isArray(parsedValue.files)) {
          return parsedValue.files.map((f: any) => ({
            name: f.name,
            url: f.publicUrl || f.url,
            size: f.fileSize
          }));
        }
        return [];
        
      default:
        // For any unknown type, return text value or parsed value
        return textValue || parsedValue || '';
    }
  } catch (error) {
    return textValue || getDefaultValue(portalType);
  }
}

// Validate transformed data
export function validateTransformedData(
  data: TransformedData,
  dataType: string,
  requiredFields?: string[]
): ValidationResult {
  const errors: ValidationError[] = [];
  const warnings: string[] = [];

  // Check required fields based on data type
  const typeRequiredFields = getRequiredFieldsByType(dataType);
  const allRequiredFields = [...typeRequiredFields, ...(requiredFields || [])];

  allRequiredFields.forEach(field => {
    if (!data[field] || (typeof data[field] === 'string' && data[field].trim() === '')) {
      errors.push({
        field,
        message: `Required field '${field}' is missing or empty`,
        value: data[field]
      });
    }
  });

  // Validate specific field formats based on data type
  switch (dataType) {
    case 'patients':
      // Validate patient-specific fields
      if (data.email && !isValidEmail(data.email)) {
        errors.push({
          field: 'email',
          message: 'Invalid email format',
          value: data.email
        });
      }
      if (data.phoneNumber && !isValidPhone(data.phoneNumber)) {
        warnings.push(`Phone number may not be properly formatted: ${data.phoneNumber}`);
      }
      if (data.dateOfBirth && !isValidDate(data.dateOfBirth)) {
        errors.push({
          field: 'dateOfBirth',
          message: 'Invalid date format',
          value: data.dateOfBirth
        });
      }
      break;

    case 'cases':
      // Validate case-specific fields
      if (data.filingDate && !isValidDate(data.filingDate)) {
        errors.push({
          field: 'filingDate',
          message: 'Invalid date format',
          value: data.filingDate
        });
      }
      if (data.settlementAmount && typeof data.settlementAmount !== 'number') {
        errors.push({
          field: 'settlementAmount',
          message: 'Settlement amount must be a number',
          value: data.settlementAmount
        });
      }
      break;

    case 'appointments':
      // Validate appointment-specific fields
      if (data.appointmentDate && !isValidDate(data.appointmentDate)) {
        errors.push({
          field: 'appointmentDate',
          message: 'Invalid date format',
          value: data.appointmentDate
        });
      }
      if (data.appointmentTime && !isValidTime(data.appointmentTime)) {
        warnings.push(`Appointment time may not be properly formatted: ${data.appointmentTime}`);
      }
      break;
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings
  };
}

// Process custom fields
export function processCustomFields(
  item: MondayItem,
  customFields: CustomField[]
): Record<string, any> {
  const result: Record<string, any> = {};

  customFields.forEach(field => {
    const columnValue = item.column_values.find(cv => cv.id === field.mondayColumnId);
    if (columnValue) {
      result[field.fieldName] = convertMondayValue(
        columnValue.value,
        columnValue.type,
        field.fieldType || 'string',
        columnValue.text
      );
    }
  });

  return result;
}

// Helper functions
function getDefaultValue(portalType: string): any {
  switch (portalType) {
    case 'number':
      return 0;
    case 'boolean':
      return false;
    case 'array':
      return [];
    case 'object':
      return {};
    case 'timestamp':
      return null;
    default:
      return '';
  }
}

function getRequiredFieldsByType(dataType: string): string[] {
  switch (dataType) {
    case 'patients':
      return ['patientName'];
    case 'cases':
      return ['caseName', 'caseNumber'];
    case 'appointments':
      return ['appointmentDate', 'patientName'];
    default:
      return [];
  }
}

function formatPhoneNumber(phone: string, countryCode?: string): string {
  // Remove all non-digit characters
  const digits = phone.replace(/\D/g, '');
  
  // Format based on country code (default to US format)
  if (countryCode === 'US' || !countryCode) {
    if (digits.length === 10) {
      return `+1-${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
    } else if (digits.length === 11 && digits[0] === '1') {
      return `+1-${digits.slice(1, 4)}-${digits.slice(4, 7)}-${digits.slice(7)}`;
    }
  }
  
  // Return with country code if available
  if (countryCode) {
    return `+${digits}`;
  }
  
  return phone;
}

function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

function isValidPhone(phone: string): boolean {
  // Very basic validation - at least 10 digits
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10;
}

function isValidDate(date: any): boolean {
  if (!date) return false;
  const parsed = new Date(date);
  return !isNaN(parsed.getTime());
}

function isValidTime(time: string): boolean {
  // Check for common time formats (HH:MM, HH:MM:SS, HH:MM AM/PM)
  const timeRegex = /^([01]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?(\s?[AP]M)?$/i;
  return timeRegex.test(time);
}

// Batch transformation for multiple items
export function transformMondayItemsBatch(
  items: MondayItem[],
  fieldMappings: FieldMapping[],
  customFields: CustomField[] = [],
  metadata?: {
    boardId?: string;
    clientId?: string;
    dataType?: string;
  }
): { transformed: TransformedData[]; errors: any[] } {
  const transformed: TransformedData[] = [];
  const errors: any[] = [];

  items.forEach(item => {
    try {
      const transformedItem = transformMondayItem(
        item,
        fieldMappings,
        customFields,
        metadata
      );
      
      // Validate if data type is specified
      if (metadata?.dataType) {
        const validation = validateTransformedData(
          transformedItem,
          metadata.dataType
        );
        
        if (!validation.isValid) {
          errors.push({
            itemId: item.id,
            itemName: item.name,
            validationErrors: validation.errors,
            warnings: validation.warnings
          });
        }
      }
      
      transformed.push(transformedItem);
    } catch (error: any) {
      errors.push({
        itemId: item.id,
        itemName: item.name,
        error: error.message
      });
    }
  });

  return { transformed, errors };
}

// Export all functions
export default {
  transformMondayItem,
  convertMondayValue,
  validateTransformedData,
  processCustomFields,
  transformMondayItemsBatch
};