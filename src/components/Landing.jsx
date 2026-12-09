import './Landing.css'

// Public front page, shown before anyone logs in.
// Borrows only the structure ideas of the STI 360 landing page (sign-in in the nav, a hero with
// highlighted words, tagged feature cards, a services list, a call-to-action band, a thesis footer).
// The look is VetCare's own: a warm cream background, the app's clinic teal with a coral accent,
// a friendly rounded serif for headings, a split hero with a live appointment card, and a bento grid.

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
  check: <path d="M20 6 9 17l-5-5" />,
  arrow: (
    <>
      <path d="M5 12h14" /><path d="m12 5 7 7-7 7" />
    </>
  ),
}

function Icon({ name, size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  )
}

function Paw({ className }) {
  return (
    <svg className={className} viewBox="0 0 64 64" fill="currentColor" aria-hidden="true">
      <ellipse cx="14" cy="26" rx="6" ry="8" transform="rotate(-20 14 26)" />
      <ellipse cx="25" cy="14" rx="6" ry="8.5" transform="rotate(-8 25 14)" />
      <ellipse cx="39" cy="14" rx="6" ry="8.5" transform="rotate(8 39 14)" />
      <ellipse cx="50" cy="26" rx="6" ry="8" transform="rotate(20 50 26)" />
      <path d="M32 30c-7 0-15 9-15 17 0 5 4 8 9 7 2.5-.4 4-1.5 6-1.5s3.5 1.1 6 1.5c5 1 9-2 9-7 0-8-8-17-15-17z" />
    </svg>
  )
}

// the first card is the large one in the bento grid
const FEATURES = [
  {
    icon: 'stethoscope',
    title: 'Book a vet appointment',
    text: 'Pick a service, a veterinarian and an open time slot. Booked slots are shown as taken, so no two pets are ever double-booked.',
    tag: 'Pet owners',
  },
  {
    icon: 'bag',
    title: 'Pet supplies shop',
    text: 'Food, treats, health and grooming products, with the live stock count on every item.',
    tag: 'Pet owners',
  },
  {
    icon: 'truck',
    title: 'Delivery or pickup',
    text: 'Choose at checkout, then follow the order until it is ready or out for delivery.',
    tag: 'Orders',
  },
  {
    icon: 'pulse',
    title: 'Real-time stock',
    text: 'Deducted the moment an order is placed, returned if it is cancelled. Every screen updates by itself.',
    tag: 'Staff',
  },
  {
    icon: 'bell',
    title: 'Alerts & reschedules',
    text: 'Notified when a visit or order changes, and ask the clinic to move a visit when plans change.',
    tag: 'Everyone',
  },
  {
    icon: 'shield',
    title: 'Clinic administration',
    text: 'Veterinarians, services, schedules, products, user roles, sales and low-stock alerts.',
    tag: 'Admin',
  },
]

const SERVICES = ['General Check-up', 'Vaccination', 'Deworming', 'Grooming', 'Dental Cleaning', 'Minor Surgery Consult']

// illustration only: what a customer's booking looks like inside the app
function HeroArt() {
  return (
    <div className="vc-art" aria-hidden="true">
      <div className="vc-blob" />
      <div className="vc-appt">
        <div className="vc-appt-top">
          <span className="vc-pet">🐶</span>
          <div>
            <div className="vc-appt-pet">Max</div>
            <div className="vc-appt-sub">Golden Retriever · 3 yrs</div>
          </div>
          <span className="vc-status">Confirmed</span>
        </div>
        <div className="vc-appt-rows">
          <div><span>Service</span><strong>Vaccination</strong></div>
          <div><span>Veterinarian</span><strong>Dr. Santos</strong></div>
          <div><span>When</span><strong>Fri · 10:00 AM</strong></div>
        </div>
      </div>
      <div className="vc-float vc-float-order">
        <span className="vc-float-icon"><Icon name="truck" size={16} /></span>
        <div><strong>Order out for delivery</strong><span>Puppy Kibble 3kg × 2</span></div>
      </div>
      <div className="vc-float vc-float-stock">
        <span className="vc-dot" /> Stock updated live
      </div>
    </div>
  )
}

export default function Landing({ onLogin, onSignup }) {
  return (
    <div className="vc-page">
      <nav className="vc-nav">
        <div className="vc-brand">
          <span className="vc-brand-badge"><Paw className="vc-brand-paw" /></span>
          VetCare
        </div>
        <div className="vc-nav-links">
          <a href="#features">Features</a>
          <a href="#services">Services</a>
        </div>
        <div className="vc-nav-right">
          <button className="vc-link" onClick={onLogin}>Log in</button>
          <button className="vc-btn vc-btn-dark" onClick={onSignup}>Sign up</button>
        </div>
      </nav>

      <section className="vc-hero">
        <div className="vc-hero-text">
          <span className="vc-kicker"><Paw className="vc-kicker-paw" /> Veterinary clinic &amp; pet shop</span>
          <h1>
            Good care for every <em>wag</em>, <em className="coral">purr</em> and chirp.
          </h1>
          <p>
            Book a visit with our veterinarians, order pet supplies for delivery or pickup, and see what is in
            stock right now, all from one account.
          </p>
          <div className="vc-hero-actions">
            <button className="vc-btn vc-btn-primary" onClick={onSignup}>
              Book your first visit <Icon name="arrow" size={18} />
            </button>
            <button className="vc-btn vc-btn-ghost" onClick={onLogin}>Log in</button>
          </div>
          <ul className="vc-hero-points">
            <li><Icon name="check" size={16} /> No double booking</li>
            <li><Icon name="check" size={16} /> Pickup or delivery</li>
            <li><Icon name="check" size={16} /> Live stock</li>
          </ul>
        </div>
        <HeroArt />
      </section>

      <section id="features" className="vc-section">
        <div className="vc-section-head">
          <span className="vc-eyebrow">What VetCare does</span>
          <h2>One system for the clinic, the shop and the stock room</h2>
        </div>
        <div className="vc-bento">
          {FEATURES.map((f, i) => (
            <article key={f.title} className={`vc-tile ${i === 0 ? 'vc-tile-big' : ''}`}>
              <span className="vc-tile-icon"><Icon name={f.icon} /></span>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
              <span className="vc-tag">{f.tag}</span>
              {i === 0 && <Paw className="vc-tile-paw" />}
            </article>
          ))}
        </div>
      </section>

      <section id="services" className="vc-section">
        <div className="vc-services">
          <div>
            <span className="vc-eyebrow light">Clinic services</span>
            <h2>Book any of these online</h2>
            <p>Choose a service, then pick a veterinarian and a time that suits you.</p>
          </div>
          <ul className="vc-service-list">
            {SERVICES.map((s) => (
              <li key={s}><span><Icon name="check" size={14} /></span>{s}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="vc-section">
        <div className="vc-cta">
          <div>
            <h2>Your pet&apos;s next visit is a minute away.</h2>
            <p>Create a free customer account and book today.</p>
          </div>
          <button className="vc-btn vc-btn-light" onClick={onSignup}>
            Get started <Icon name="arrow" size={18} />
          </button>
          <Paw className="vc-cta-paw" />
        </div>
      </section>

      <footer className="vc-footer">
        <div className="vc-brand small">
          <span className="vc-brand-badge"><Paw className="vc-brand-paw" /></span>
          VetCare
        </div>
        <p className="vc-footer-thesis">
          <strong>Thesis project</strong> · VetCare: An Integrated Online System for Veterinary Appointment
          Booking, Pet Supplies Ordering with Delivery or Pickup Option, and Real-Time Stock Checking
        </p>
        <span className="vc-footer-copy">© 2026 VetCare</span>
      </footer>
    </div>
  )
}
