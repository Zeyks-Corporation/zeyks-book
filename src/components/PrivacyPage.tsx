import React from 'react';
import { PublicLayout } from './PublicLayout';
import { PRIMARY, PageHero, PageSection } from './PublicPage';

export const PrivacyPage: React.FC<{
  currentPath?: string;
  navigate?: (to: string) => void;
  onSignIn: () => void;
}> = ({ currentPath = '/privacy', navigate = () => {}, onSignIn }) => {
  return (
    <PublicLayout currentPath={currentPath} navigate={navigate} onSignIn={onSignIn}>
      <PageHero
        eyebrow="Data Protection & Privacy"
        title="Know where your accounting data lives."
        lead="Zeyks Book is a managed cloud app. Business records are kept in Google Cloud Firestore; sign-in uses Firebase Authentication. Here is what that means in practice."
      />
      <div className="mx-auto max-w-5xl space-y-5 bg-transparent px-5 sm:px-8">
        <PageSection heading="1. Data Ownership & Storage Isolation">
          <p>
            Business records are stored in Google Cloud Firestore, a managed cloud database. The database refuses direct access from any browser: every request goes through our server, which checks who is signed in and limits records to that person's business membership. This is cloud storage, not a database hosted in your own account. Sign-in is provided by Firebase Authentication using your Google account. Google processes the identity information needed to sign you in. Google is a third party that processes information needed to operate the app.
          </p>
        </PageSection>
        <PageSection heading="2. Analytics and Third-Party Services">
          <p>
            The app does not use behavioral ad pixels or session recording tools. Core app functions rely on Google Firebase (database and sign-in) and Vercel (hosting and page-view counts), and contact messages are sent through the configured email service. Google Fonts may be contacted to load typefaces. These providers receive the technical information required for their services; review their policies for their handling practices. To keep the site safe and see how it is used, we keep the IP address, approximate place, internet provider, first page and time of a visit for up to 30 days; only our staff can see this.
          </p>
        </PageSection>
        <PageSection heading="3. Demo Mode & Sample Data">
          <p>
            The interactive demo starts with sample books and keeps your demo edits only while the page stays open — refreshing resets it to the sample data. Demo data is separate from a signed-in business account and nothing from the demo is saved to your browser or sent to the server.
          </p>
        </PageSection>
        <PageSection heading="4. IRD Compliance & Export Rights">
          <p>
            Settings provides a downloadable JSON snapshot of your books. It is a manual backup; automatic backup frequency, recovery time, and restore are not currently documented, and restore is not available in the app. Reports and exports do not establish IRD approval or replace advice from a qualified accountant.
          </p>
        </PageSection>
        <PageSection heading="5. Company, trial, and service commitments">
          <p>
            The team works from Janakpur, with a branch in Biratnagar, but no registered company identity, uptime guarantee, trial terms, or refund policy is published yet. Contact us before subscribing if these details affect your decision.
          </p>
        </PageSection>
      </div>
      <div className="bg-transparent px-5 pb-24 pt-14 text-center">
        <button type="button" onClick={onSignIn} className={PRIMARY}>Get started</button>
      </div>
    </PublicLayout>
  );
};
