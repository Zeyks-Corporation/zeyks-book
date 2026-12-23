import React, { useId, useState } from 'react';
import { PublicLayout } from './PublicLayout';
import { Reveal } from './Reveal';

const EASE = 'ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none';
/* 16px on phones: iOS zooms the whole page into any smaller input. */
const INPUT = 'mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-base text-slate-950 outline-none transition-colors duration-200 placeholder:text-slate-400 focus:border-[#178664] focus:ring-2 focus:ring-[#178664]/15 disabled:bg-slate-50 disabled:text-slate-500 sm:text-sm';

const Field: React.FC<{ label: string; children: (id: string) => React.ReactNode }> = ({ label, children }) => {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-semibold text-slate-700">
        {label} <span aria-hidden="true" className="text-[var(--destructive)]">*</span>
      </label>
      {children(id)}
    </div>
  );
};

/* Hover is read from the outer element, which stays put while the card lifts. */
const InfoCard: React.FC<{ title: string; delay: number; children: React.ReactNode }> = ({ title, delay, children }) => (
  <Reveal delay={delay} className="group">
    <div className={`rounded-2xl border border-slate-200/80 bg-white/90 p-6 backdrop-blur-md transition-[transform,border-color,box-shadow] duration-300 group-hover:transform-[translateY(-2px)] group-hover:border-slate-300 group-hover:shadow-[0_14px_32px_-20px_rgba(15,23,42,0.12)] sm:p-7 ${EASE}`}>
      <h2 className="text-sm font-bold tracking-tight text-slate-950">{title}</h2>
      {children}
    </div>
  </Reveal>
);

const INFO_LINK = 'mt-2 inline-block text-sm font-medium text-slate-700 transition-colors hover:text-[#178664]';

export const ContactPage: React.FC<{
  currentPath: string;
  navigate: (to: string) => void;
  onSignIn: () => void;
}> = ({ currentPath, navigate, onSignIn }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) return;

    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, message }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to send message.');
      }

      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message via Resend.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <PublicLayout currentPath={currentPath} navigate={navigate} onSignIn={onSignIn}>
      <section className="mx-auto max-w-5xl bg-transparent px-5 pb-10 pt-16 sm:px-8 lg:pt-24">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#178664]">Contact Us</p>
        <h1 className="mt-2.5 text-4xl font-bold leading-[1.1] tracking-[-0.03em] text-slate-950 sm:text-5xl">
          We’d love to hear from you
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-[17px]">
          Have questions about setting up Zeyks Book for your shop, agency or books?
          Send us a message and we will reply by email.
        </p>
      </section>

      <section className="mx-auto grid max-w-5xl grid-cols-1 items-start gap-6 bg-transparent px-5 pb-24 sm:px-8 lg:grid-cols-12 lg:gap-8">
        <Reveal className="min-w-0 lg:col-span-7">
          <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-7 backdrop-blur-md sm:p-9">
            {submitted ? (
              <div role="status" className="py-12 text-center">
                <h2 className="text-2xl font-bold tracking-[-0.02em] text-slate-950">Message Sent!</h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">
                  Thank you for reaching out. Your message has been processed via Resend and sent to our team.
                </p>
                <button
                  type="button"
                  className={`mt-7 rounded-full border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-900 transition-all duration-200 hover:border-slate-950 hover:bg-slate-50 active:scale-[0.98] motion-reduce:active:scale-100 ${EASE}`}
                  onClick={() => {
                    setName('');
                    setEmail('');
                    setMessage('');
                    setSubmitted(false);
                  }}
                >
                  Send another message
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                {error && (
                  <div role="alert" className="rounded-xl border border-[var(--destructive)]/30 bg-[var(--destructive-bg)] p-3 text-[13px] text-[var(--destructive)]">
                    {error}
                  </div>
                )}

                <Field label="Full Name">
                  {(id) => (
                    <input
                      id={id}
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ram Shrestha"
                      className={INPUT}
                      disabled={loading}
                    />
                  )}
                </Field>

                <Field label="Email Address">
                  {(id) => (
                    <input
                      id={id}
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="ram@example.com"
                      className={INPUT}
                      disabled={loading}
                    />
                  )}
                </Field>

                <Field label="Message">
                  {(id) => (
                    <textarea
                      id={id}
                      required
                      rows={4}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="How can we help your business?"
                      className={`${INPUT} min-h-[140px] resize-y`}
                      disabled={loading}
                    />
                  )}
                </Field>

                <button
                  type="submit"
                  disabled={loading}
                  className={`mt-2 w-full rounded-full bg-[#178664] py-3.5 text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-px hover:bg-[#126B50] hover:shadow-[0_8px_20px_-8px_rgba(23,134,100,0.45)] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60 motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100 ${EASE}`}
                >
                  {loading ? 'Sending via Resend…' : <>Send message <span aria-hidden="true">&rarr;</span></>}
                </button>
              </form>
            )}
          </div>
        </Reveal>

        <div className="flex min-w-0 flex-col gap-5 lg:col-span-5">
          <InfoCard title="Email" delay={70}>
            <a href="mailto:contact@zeyksbook.app" className={INFO_LINK}>contact@zeyksbook.app</a>
          </InfoCard>

          <InfoCard title="Where we work" delay={140}>
            <div className="mt-2 space-y-0.5 text-sm text-slate-700">
              <p>Head office: Janakpur, Nepal</p>
              <p>Branch: Biratnagar, Nepal</p>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-500">
              Books are kept online, so shops in both cities — and anywhere else in Nepal — are served the same way.
            </p>
          </InfoCard>

          <InfoCard title="Support and plans" delay={210}>
            <a href="https://wa.me/9779701066114" target="_blank" rel="noopener noreferrer" className={INFO_LINK}>
              +977 9701066114
            </a>
            <p className="mt-0.5 text-xs font-medium text-[#178664]">(Biratnagar branch, WhatsApp)</p>
          </InfoCard>
        </div>
      </section>
    </PublicLayout>
  );
};
