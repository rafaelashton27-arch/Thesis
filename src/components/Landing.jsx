import './Landing.css'

// Public front page, shown before anyone logs in.
// Same layout as the STI 360 landing page (centred hero, feature cards, pills, CTA band, thesis footer),
// recoloured for a veterinary clinic: teal (care), warm amber (pets) and soft blue.

// 24px line icons (Lucide shapes), drawn in the current text colour
const ICONS = {
  stethoscope: (
    <>
      <path d="M11 2v2" /><path d="M5 2v2" />
      <path d="M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1" />
      <path d="M8 15a6 6 0 0 0 12 0v-3" /><circle cx="20" cy="10" r="2" />
    </>
  ),
  bag: (
    <>
      <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" /><path d="M3 6h18" />
      <path d="M16 10a4 4 0 0 1-8 0" />
    </>
  ),
  truck: (
    <>
      <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" /><path d="M15 18H9" />
      <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
      <circle cx="17" cy="18" r="2" /><circle cx="7" cy="18" r="2" />
    </>
  ),
  pulse: <path d="M22 12h-4l-3 9L9 3l-3 9H2" />,
  bell: (
    <>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </>
  ),
  shield: (
    <>
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
}

function Icon({ name }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  )
}

// filled paw print, used in the logo and as faint decoration behind the hero
function Paw({ className, style }) {
  return (
    <svg className={className} style={style} viewBox="0 0 64 64" fill="currentColor" aria-hidden="true">
      <ellipse cx="14" cy="26" rx="6" ry="8" transform="rotate(-20 14 26)" />
      <ellipse cx="25" cy="14" rx="6" ry="8.5" transform="rotate(-8 25 14)" />
      <ellipse cx="39" cy="14" rx="6" ry="8.5" transform="rotate(8 39 14)" />
      <ellipse cx="50" cy="26" rx="6" ry="8" transform="rotate(20 50 26)" />
      <path d="M32 30c-7 0-15 9-15 17 0 5 4 8 9 7 2.5-.4 4-1.5 6-1.5s3.5 1.1 6 1.5c5 1 9-2 9-7 0-8-8-17-15-17z" />
    </svg>
  )
}

const FEATURES = [
  {
    icon: 'stethoscope',
    title: 'Vet Appointments',
    text: 'Pick a service, a veterinarian and an open time slot. Booked slots are shown as taken, so no two pets are ever double-booked.',
    tag: 'Pet owners',
  },
  {
    icon: 'bag',
    title: 'Pet Supplies Shop',
    text: 'Browse food, treats, health and grooming products by category, with the live stock count shown on every item.',
    tag: 'Pet owners',
  },
  {
    icon: 'truck',
    title: 'Delivery or Pickup',
    text: 'Choose store pickup or home delivery at checkout, then follow each order from Pending to Ready or Out for Delivery.',
    tag: 'Orders',
  },
  {
    icon: 'pulse',
    title: 'Real-Time Stock',
    text: 'Stock is deducted the moment an order is placed and returned if it is cancelled. Every open screen updates without refreshing.',
    tag: 'Staff',
  },
  {
    icon: 'bell',
    title: 'Alerts & Reschedules',
    text: 'Get notified when an appointment or order changes status, and ask the clinic to move a visit when plans change.',
    tag: 'Notifications',
  },
  {
    icon: 'shield',
    title: 'Clinic Administration',
    text: 'Manage veterinarians, services and schedules, products and categories, user roles, and watch sales and low-stock alerts.',
    tag: 'Admin',
  },
]

const SERVICES = [
  ['General Check-up', '#0f8f7e'],
  ['Vaccination', '#e07a2e'],
  ['Deworming', '#4a7fd4'],
  ['Grooming', '#0f8f7e'],
  ['Dental Cleaning', '#e07a2e'],
  ['Minor Surgery Consult', '#4a7fd4'],
]

// faint paws scattered behind the hero: [left, top, size, rotation, opacity]
const PAWS = [
  ['8%', '120px', 56, -25, 0.07],
  ['16%', '330px', 34, 15, 0.06],
  ['84%', '150px', 46, 20, 0.07],
  ['90%', '360px', 30, -10, 0.06],
  ['76%', '470px', 24, 35, 0.05],
  ['4%', '520px', 28, -40, 0.05],
]

export default function Landing({ onLogin, onSignup }) {
  return (
    <div className="lp-page">
      <nav className="lp-nav">
        <div className="lp-nav-brand">
          <Paw className="lp-nav-paw" />
          <div>
            <div className="lp-nav-logo">Vet<span>Care</span></div>
            <div className="lp-nav-logo-sub">Veterinary Clinic &amp; Pet Shop</div>
          </div>
        </div>
        <div className="lp-nav-right">
          <button className="lp-nav-link" onClick={onSignup}>Sign Up</button>
          <button className="lp-nav-cta" onClick={onLogin}>Log In</button>
        </div>
      </nav>

      <section className="lp-hero">
        {PAWS.map(([left, top, size, rot, op]) => (
          <Paw key={left + top} className="lp-hero-paw" style={{ left, top, width: size, height: size, opacity: op, transform: `rotate(${rot}deg)` }} />
        ))}
        <h1 className="lp-hero-title">
          One clinic for <span className="teal">happier,</span> <span className="amber">healthier pets</span>
        </h1>
        <p className="lp-hero-sub">
          VetCare brings veterinary appointment booking, pet supplies ordering with delivery or pickup, and
          real-time stock checking into one connected online system.
        </p>
        <div className="lp-hero-actions">
          <button className="lp-btn-primary" onClick={onSignup}>Create a free account</button>
          <button className="lp-btn-secondary" onClick={onLogin}>I already have an account</button>
        </div>
      </section>

      <section className="lp-features">
        <div className="lp-features-label">What&apos;s inside</div>
        <h2 className="lp-features-title">Everything your pet needs, in one place</h2>
        <div className="lp-cards">
          {FEATURES.map((f) => (
            <div key={f.title} className="lp-card">
              <div className="lp-card-icon"><Icon name={f.icon} /></div>
              <div className="lp-card-title">{f.title}</div>
              <p className="lp-card-desc">{f.text}</p>
              <span className="lp-card-tag">{f.tag}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="lp-roles">
        <h2 className="lp-roles-title">Clinic services you can book online</h2>
        <div className="lp-roles-grid">
          {SERVICES.map(([name, color]) => (
            <div key={name} className="lp-role-pill">
              <span className="lp-role-pill-dot" style={{ background: color }} />
              {name}
            </div>
          ))}
        </div>
      </section>

      <section className="lp-cta">
        <div className="lp-cta-inner">
          <Paw className="lp-cta-paw" />
          <h2 className="lp-cta-title">Ready to book your pet&apos;s next visit?</h2>
          <p className="lp-cta-sub">Sign up in under a minute. New accounts are free customer accounts.</p>
          <button className="lp-cta-btn" onClick={onSignup}>Get started</button>
        </div>
      </section>

      <footer className="lp-footer">
        <div className="lp-footer-main">
          <div>
            <div className="lp-footer-logo">Vet<span>Care</span></div>
            <div className="lp-footer-tagline">Veterinary Clinic &amp; Pet Shop · Integrated Online System</div>
          </div>
          <div className="lp-footer-thesis">
            <strong>Thesis Project</strong>
            VetCare: An Integrated Online System for Veterinary Appointment Booking, Pet Supplies Ordering with
            Delivery or Pickup Option, and Real-Time Stock Checking
          </div>
        </div>
        <div className="lp-footer-divider" />
        <div className="lp-footer-copy">© 2026 VetCare · Integrated Online System</div>
      </footer>
    </div>
  )
}
