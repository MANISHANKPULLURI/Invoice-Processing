import type { Check } from './check';
import { failResult, findApprovedVendor, passResult, skipResult } from './helpers';

export const bankMismatchCheck: Check = {
  code: 'BANK_MISMATCH',
  /**
   * Flags bank details that differ from the approved vendor record as fraud risk.
   */
  run(context) {
    const { fields, vendors } = context;
    const vendor = findApprovedVendor(fields, vendors);
    if (vendor === null) {
      return skipResult('BANK_MISMATCH', 'No approved vendor, so bank details cannot be compared.');
    }
    if (fields.bankAccount === null && fields.ifsc === null) {
      return skipResult('BANK_MISMATCH', 'No bank account or IFSC on the invoice to compare.');
    }

    const accountDiffers = fields.bankAccount !== null && fields.bankAccount !== vendor.bankAccount;
    const ifscDiffers =
      fields.ifsc !== null && fields.ifsc.toUpperCase().replace(/\s+/g, '') !== vendor.ifsc;

    if (accountDiffers || ifscDiffers) {
      const invoiceAccount = fields.bankAccount ?? 'not stated';
      const invoiceIfsc = fields.ifsc ?? 'not stated';
      return failResult({
        code: 'BANK_MISMATCH',
        severity: 'FRAUD',
        message: `Bank details differ from the vendor record. Invoice account ${invoiceAccount} with IFSC ${invoiceIfsc}; on file for ${vendor.name}: account ${vendor.bankAccount} with IFSC ${vendor.ifsc}.`,
        invoiceValue: `Account ${invoiceAccount}, IFSC ${invoiceIfsc}`,
        expectedValue: `Account ${vendor.bankAccount}, IFSC ${vendor.ifsc}`,
        nextAction: `Call ${vendor.name} on the number on file, ${vendor.phone}. Never call a number printed on the invoice and never change bank details from the invoice.`,
      });
    }

    return passResult('BANK_MISMATCH', 'Bank account and IFSC match the approved vendor record.');
  },
};
