import { COMPANY_URL, LEGAL_NAME, PRODUCT_NAME } from "../lib/brand";

// Who makes the product, with the company website.
export default function CompanyLine({ className }: { className?: string }) {
  return (
    <p className={className}>
      &copy; {new Date().getFullYear()} {PRODUCT_NAME}, a product of {LEGAL_NAME} &middot;{" "}
      <a href={COMPANY_URL} target="_blank" rel="noopener">{new URL(COMPANY_URL).host}</a>
    </p>
  );
}
