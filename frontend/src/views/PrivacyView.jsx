import React from 'react';
import { Link } from 'react-router-dom';
import { useSiteSettings } from '@/hooks/useSiteSettings';

// What this site and the Skandaxis app actually collect. Update it when that changes.
function Section({ title, children }) {
  return (
    <section className="space-y-2">
      <h2 className="font-serif text-xl font-medium text-foreground">{title}</h2>
      <div className="space-y-2 text-sm leading-relaxed text-foreground/80">{children}</div>
    </section>
  );
}

export default function PrivacyView() {
  const { contact } = useSiteSettings();

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-12 sm:px-6">
      <header className="space-y-2">
        <h1 className="font-serif text-3xl font-medium text-foreground">Privacy policy</h1>
        <p className="text-sm text-muted-foreground">Last updated 29 December 2026</p>
        <p className="text-sm leading-relaxed text-foreground/80">
          This policy covers the Skandaxis website and the Skandaxis mobile app, both run by Skandaxis.
          On Google Play, the app is published by the developer rajkrish63 on behalf of the owner of Skandaxis.
        </p>
        <p className="rounded-md bg-muted px-3 py-2 text-sm leading-relaxed text-foreground/80">
          Company details: our registered company name and address will be added here once registration is complete.
        </p>
        <p className="text-sm leading-relaxed text-foreground/80">
          Skandaxis is an independent service. It is not affiliated with, authorised by or endorsed by any bank or
          government body.
        </p>
      </header>

      <Section title="What we collect">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            Account: your name, email address and, if you give it, phone number. Passwords are stored only in
            scrambled (hashed) form by our sign-in provider. If you sign in with Google, we receive your name,
            email address and profile picture.
          </li>
          <li>Profile: your city, preferred property type and budget, if you add them.</li>
          <li>Activity: the properties you save and, while signed in, the properties you view.</li>
          <li>
            Advisor requests: your name, phone number, email, message, the property and help you asked for, your
            acceptance of any service agreement, and the IP address and browser or app details sent with it.
          </li>
          <li>
            Location (app only, optional): if you choose to use your location, the app asks permission and turns
            your position into a city name using your phone&apos;s location service. We save only the city name.
          </li>
          <li>Security: our server uses your IP address to limit abuse.</li>
        </ul>
        <p>
          Your browser or phone keeps you signed in and remembers settings in its own storage. We do not show
          ads, use analytics trackers or sell your data.
        </p>
      </Section>

      <Section title="Why we use it">
        <p>
          To show listings and keep your saved list, to contact you about your requests and provide the help you
          ask for, and to keep the service secure.
        </p>
      </Section>

      <Section title="Services we rely on">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Supabase: database and sign-in, hosted in Mumbai, India.</li>
          <li>An SMS provider: if you verify your phone number in the app, it receives the number to send you a code.</li>
          <li>Render and Vercel: hosting for our server and website.</li>
          <li>
            Google: Google sign-in, maps on property pages, the viewer the app uses for bank notice PDFs, and
            your phone&apos;s location service on Android.
          </li>
          <li>WhatsApp: only if you choose to message us there.</li>
        </ul>
        <p>Property photos can load from other image hosts, which then see your IP address.</p>
      </Section>

      <Section title="Keeping and deleting your data">
        <p>
          We keep your data while you have an account. In the app, Profile → Delete account removes your account,
          profile, saved and viewed properties, and clears your name, phone, email and message from your advisor
          requests. If you accepted a paid-assistance service agreement, that agreement and its request are kept
          as the contract record.
        </p>
        <p>
          Without the app, use our{' '}
          <Link className="underline hover:text-foreground" to="/delete-account">
            account deletion page
          </Link>
          . You can also email us to see, correct or delete your data.
        </p>
      </Section>

      <Section title="Children">
        <p>Our services are for adults. We do not knowingly collect data from anyone under 18.</p>
      </Section>

      <Section title="Changes and contact">
        <p>If this policy changes, we will update this page and its date.</p>
        <p>
          Email{' '}
          <a className="underline hover:text-foreground" href={`mailto:${contact.support_email}`}>
            {contact.support_email}
          </a>
          {contact.office_address ? ` or write to ${contact.office_address}.` : '.'}
        </p>
      </Section>
    </div>
  );
}
