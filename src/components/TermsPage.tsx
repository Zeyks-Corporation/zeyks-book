import React from 'react';
import { PublicLayout } from './PublicLayout';
import { PRIMARY, PageHero, PageSection } from './PublicPage';

export const TermsPage: React.FC<{
  currentPath?: string;
  navigate?: (to: string) => void;
  onSignIn: () => void;
}> = ({ currentPath = '/terms', navigate = () => {}, onSignIn }) => {
  return (
    <PublicLayout currentPath={currentPath} navigate={navigate} onSignIn={onSignIn}>
      <PageHero
        eyebrow="Terms of Service"
        title="Terms & Operational Guarantees"
        lead="Simple, transparent terms designed to protect your business integrity and statutory accounting practices in Nepal."
      />
      <div className="mx-auto max-w-5xl space-y-5 bg-transparent px-5 sm:px-8">
        <PageSection heading="1. Service Scope & Double-Entry Accounting">
          <p>
            Zeyks Book provides double-entry general ledger management, Bikram Sambat (BS) date conversion, IRD 13% VAT calculation, and financial statement generation. Users are responsible for maintaining accurate input records.
          </p>
        </PageSection>
        <PageSection heading="2. Account Credentials & Security">
          <p>
            You are responsible for maintaining the confidentiality of your account authentication details. All data access requests require valid bearer tokens issued through authenticated user sessions.
          </p>
        </PageSection>
        <PageSection heading="3. Payment Processing & Gateway Terms">
          <p>
            Online payment collection via eSewa or Khalti is subject to the respective payment provider's operational terms and verification criteria. Zeyks Book processes verified webhook confirmations directly into settlement ledgers.
          </p>
        </PageSection>
      </div>
      <div className="bg-transparent px-5 pb-24 pt-14 text-center">
        <button type="button" onClick={onSignIn} className={PRIMARY}>Accept & Get Started</button>
      </div>
    </PublicLayout>
  );
};
