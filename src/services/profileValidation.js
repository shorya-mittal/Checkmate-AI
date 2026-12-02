/**
 * Profile Validation Service for ApplyIQ
 * Validates personal, contact, address, education, and employment data
 */

// Email regex pattern conforming to standard RFC 5322 specifications
const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

// Basic phone regex (allows international codes, dashes, parentheses, spaces)
const PHONE_REGEX = /^[+]?[(]?[0-9]{1,4}[)]?[-\s./0-9]{6,16}$/;

// Standard URL regex
const URL_REGEX = /^(https?:\/\/)?(www\.)?[-a-zA-Z0-9@:%._+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b([-a-zA-Z0-9()@:%_+.~#?&//=]*)$/;

/**
 * Validates Personal details
 * @param {Object} personal
 * @returns {{ isValid: boolean, errors: Record<string, string> }}
 */
export function validatePersonalDetails(personal = {}) {
  const errors = {};

  if (!personal.fullName || personal.fullName.trim().length === 0) {
    errors.fullName = 'Full legal name is required.';
  } else if (personal.fullName.trim().length < 2) {
    errors.fullName = 'Full name must be at least 2 characters.';
  }

  if (personal.dob) {
    const dobDate = new Date(personal.dob);
    const now = new Date();
    if (isNaN(dobDate.getTime())) {
      errors.dob = 'Please enter a valid date of birth.';
    } else if (dobDate > now) {
      errors.dob = 'Date of birth cannot be in the future.';
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors
  };
}

/**
 * Validates Contact information
 * @param {Object} contact
 * @returns {{ isValid: boolean, errors: Record<string, string> }}
 */
export function validateContactInfo(contact = {}) {
  const errors = {};

  if (!contact.email || contact.email.trim().length === 0) {
    errors.email = 'Primary email address is required.';
  } else if (!EMAIL_REGEX.test(contact.email.trim())) {
    errors.email = 'Please provide a valid email format (e.g. name@domain.com).';
  }

  if (contact.secondaryEmail && contact.secondaryEmail.trim().length > 0) {
    if (!EMAIL_REGEX.test(contact.secondaryEmail.trim())) {
      errors.secondaryEmail = 'Please provide a valid secondary email format.';
    } else if (contact.secondaryEmail.trim().toLowerCase() === contact.email?.trim().toLowerCase()) {
      errors.secondaryEmail = 'Secondary email should be different from primary email.';
    }
  }

  if (contact.phone && contact.phone.trim().length > 0) {
    if (!PHONE_REGEX.test(contact.phone.trim())) {
      errors.phone = 'Please provide a valid phone number (e.g. +1 555-123-4567).';
    }
  }

  if (contact.alternatePhone && contact.alternatePhone.trim().length > 0) {
    if (!PHONE_REGEX.test(contact.alternatePhone.trim())) {
      errors.alternatePhone = 'Please provide a valid alternate phone number.';
    }
  }

  if (contact.linkedin && contact.linkedin.trim().length > 0) {
    if (!URL_REGEX.test(contact.linkedin.trim())) {
      errors.linkedin = 'Please provide a valid LinkedIn URL.';
    }
  }

  if (contact.portfolio && contact.portfolio.trim().length > 0) {
    if (!URL_REGEX.test(contact.portfolio.trim())) {
      errors.portfolio = 'Please provide a valid website URL.';
    }
  }

  if (contact.github && contact.github.trim().length > 0) {
    if (!URL_REGEX.test(contact.github.trim())) {
      errors.github = 'Please provide a valid GitHub profile URL.';
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors
  };
}

/**
 * Validates Address information
 * @param {Object} address
 * @returns {{ isValid: boolean, errors: Record<string, string> }}
 */
export function validateAddressInfo(address = {}) {
  const errors = {};

  if (address.zipCode && address.zipCode.trim().length > 0) {
    // Basic postal code sanity check (length between 3 and 12 chars)
    if (address.zipCode.trim().length < 3 || address.zipCode.trim().length > 12) {
      errors.zipCode = 'Please enter a valid postal or ZIP code.';
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors
  };
}

/**
 * Validates an Education record
 * @param {Object} edu
 * @returns {{ isValid: boolean, errors: Record<string, string> }}
 */
export function validateEducationRecord(edu = {}) {
  const errors = {};

  if (!edu.institution || edu.institution.trim().length === 0) {
    errors.institution = 'Institution or university name is required.';
  }

  if (!edu.degree || edu.degree.trim().length === 0) {
    errors.degree = 'Degree or certificate title is required.';
  }

  if (edu.graduationYear && edu.graduationYear.trim().length > 0) {
    const year = parseInt(edu.graduationYear.trim(), 10);
    const currentYear = new Date().getFullYear();
    if (isNaN(year) || year < 1940 || year > currentYear + 10) {
      errors.graduationYear = `Please enter a valid 4-digit graduation year (1940 - ${currentYear + 10}).`;
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors
  };
}

/**
 * Validates an Employment record
 * @param {Object} emp
 * @returns {{ isValid: boolean, errors: Record<string, string> }}
 */
export function validateEmploymentRecord(emp = {}) {
  const errors = {};

  if (!emp.company || emp.company.trim().length === 0) {
    errors.company = 'Company or employer name is required.';
  }

  if (!emp.title || emp.title.trim().length === 0) {
    errors.title = 'Job title is required.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors
  };
}

/**
 * Validates an entire profile bundle
 * @param {Object} profile
 * @returns {{ isValid: boolean, errors: Record<string, Record<string, string>> }}
 */
export function validateEntireProfile(profile = {}) {
  const personalVal = validatePersonalDetails(profile.personal);
  const contactVal = validateContactInfo(profile.contact);
  const addressVal = validateAddressInfo(profile.address);

  const errors = {};
  if (!personalVal.isValid) errors.personal = personalVal.errors;
  if (!contactVal.isValid) errors.contact = contactVal.errors;
  if (!addressVal.isValid) errors.address = addressVal.errors;

  return {
    isValid: Object.keys(errors).length === 0,
    errors
  };
}
