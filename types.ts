
export interface QuotationItem {
  particulars: string;
  qty: string;
  rate: string;
  amount: number;
}

export interface HeaderData {
  gstin: string;
  mobile: string;
  shopName: string;
  addressLine1: string;
  addressLine2: string;
}

export interface CustomerData {
  no: string;
  to: string;
  date: string;
  gstNo: string;
}

export interface TaxData {
  discountPercent: number;
  sgstPercent: number;
  cgstPercent: number;
  igstPercent: number;
}
