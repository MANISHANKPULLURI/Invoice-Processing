import { normalizeGstin } from '../utils/normalize';
import type { Check } from './check';
import { failResult, findVendorByGstin, findVendorByName, passResult, skipResult } from './helpers';

export const unknownVendorCheck: Check = {
  code: 'UNKNOWN_VENDOR',
  /**
   * Holds invoices from vendors that are not approved or whose name and GSTIN disagree.
   */
  run(context) {
    const { fields, vendors } = context;
    if (fields.gstin === null && fields.vendorName === null) {
      return skipResult(
        'UNKNOWN_VENDOR',
        'Neither a GSTIN nor a vendor name is available to identify the vendor.',
      );
    }

    const byGstin = fields.gstin ? findVendorByGstin(vendors, fields.gstin) : null;
    const byName = fields.vendorName ? findVendorByName(vendors, fields.vendorName) : null;

    if (fields.gstin !== null && byGstin === null) {
      return failResult({
        code: 'UNKNOWN_VENDOR',
        severity: 'HOLD',
        message: `GSTIN ${normalizeGstin(fields.gstin)} is not an approved vendor.`,
        invoiceValue: normalizeGstin(fields.gstin),
        expectedValue: 'A GSTIN on the approved vendor list',
        nextAction: 'Check the vendor master or ask procurement to onboard this vendor.',
      });
    }

    if (byGstin !== null && fields.vendorName !== null && byName?.id !== byGstin.id) {
      return failResult({
        code: 'UNKNOWN_VENDOR',
        severity: 'HOLD',
        message: `Vendor name ${fields.vendorName} does not match GSTIN ${byGstin.gstin}, which belongs to ${byGstin.name}.`,
        invoiceValue: `${fields.vendorName} / ${byGstin.gstin}`,
        expectedValue: `${byGstin.name} / ${byGstin.gstin}`,
        nextAction: 'Ask the vendor to confirm their legal name and GSTIN.',
      });
    }

    const vendor = byGstin ?? byName;
    if (vendor === null) {
      return failResult({
        code: 'UNKNOWN_VENDOR',
        severity: 'HOLD',
        message: `Vendor ${fields.vendorName ?? 'unknown'} is not an approved vendor.`,
        invoiceValue: fields.vendorName,
        expectedValue: 'A vendor on the approved vendor list',
        nextAction: 'Check the vendor master or ask procurement to onboard this vendor.',
      });
    }

    return passResult('UNKNOWN_VENDOR', `Matched approved vendor ${vendor.name}.`);
  },
};
