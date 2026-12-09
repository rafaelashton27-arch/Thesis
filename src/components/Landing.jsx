import { NavIcon } from './ui'
import { fmtTime } from '../utils'

// Public front page, shown before anyone logs in. Uses the app's own theme
// (teal primary, cards, badges, slots) so it reads as the same product.

const FEATURES = [
  {
    icon: 'book',
    title: 'Book a vet appointment',
    text: 'Pick a service, a veterinarian and an open time slot. Slots already taken are shown as unavailable, so there is no double booking.',
  },
  {
    icon: 'shop',
    title: 'Order pet supplies',
    text: 'Food, treats, health and grooming products. Choose store pickup or home delivery at checkout.',
  },
  {
    icon: 'stock',
    title: 'Real-time stock checking',
    text: 'Stock updates the moment anyone orders, so what you see is what is on the shelf. Nobody can buy the last item twice.',
  },
  {
    icon: 'myorders',
    title: 'Track orders and visits',
    text: 'Follow each order from Pending to Completed, get notified of changes, and request a reschedule when plans change.',
  },
]

const STEPS = [
  ['Create an account', 'Sign up free with your name and email. New accounts are customer accounts.'],
  ['Book or shop', 'Reserve a time with a veterinarian, or fill your cart with what your pet needs.'],
  ['Visit or receive', 'Come in at your slot, pick up your order at the store, or have it delivered.'],
]

const SERVICES = ['General Check-up', 'Vaccination', 'Deworming', 'Grooming', 'Dental Cleaning', 'Minor Surgery Consult']

const PREVIEW_SLOTS = [
  ['09:00', 'open'],
  ['10:00', 'taken'],
  ['11:00', 'selected'],
  ['13:00', 'open'],
  ['14:00', 'taken'],
  ['15:00', 'open'],
]

function Preview() {
  return (
    <div className="landing-preview" aria-hidden="true">
      <div className="card">
        <div className="card-head">
          <h2>Book Appointment</h2>
          <span className="live"><i /> Live</span>
        </div>
        <div className="label-text">Available times · Dr. Santos</div>
        <div className="slots">
          {PREVIEW_SLOTS.map(([t, s]) => (
            <button key={t} className={`slot ${s === 'selected' ? 'selected' : ''}`} disabled={s === 'taken'} tabIndex={-1}>
              {fmtTime(t)}
              {s === 'taken' && <small>Booked</small>}
            </button>
          ))}
        </div>
      </div>
      <div className="card landing-preview-stock">
        <div className="card-head">
          <h2>Pet Shop</h2>
          <span className="muted small">Stock</span>
        </div>
        <div className="list-item">
          <span>🦴 Puppy Kibble 3kg</span>
          <span className="badge ok">In stock</span>
        </div>
        <div className="list-item">
          <span>🐱 Cat Litter 5L</span>
          <span className="badge warn">Low stock</span>
        </div>
        <div className="list-item">
          <span>💊 Flea &amp; Tick Drops</span>
          <span className="badge bad">Out of stock</span>
        </div>
      </div>
    </div>
  )
}

export default function Landing({ onLogin, onSignup }) {
  return (
    <div className="landing">
      <header className="topbar landing-topbar">
        <div className="brand">🐾 VetCare</div>
        <nav className="landing-nav">
          <a href="#features">Features</a>
          <a href="#how">How it works</a>
          <a href="#services">Services</a>
        </nav>
        <div className="topbar-right">
          <button className="btn small" onClick={onLogin}>Log in</button>
          <button className="btn small primary" onClick={onSignup}>Sign up</button>
        </div>
      </header>

      <section className="landing-hero">
        <div className="landing-hero-text">
          <span className="badge ok landing-eyebrow">Veterinary clinic &amp; pet shop, online</span>
          <h1>Care for your pet, booked and delivered in one place.</h1>
          <p className="muted">
            Book veterinary appointments, order pet supplies for delivery or pickup, and see real-time
            stock before you buy — all from one account.
          </p>
          <div className="row">
            <button className="btn primary landing-cta" onClick={onSignup}>Create a free account</button>
            <button className="btn landing-cta" onClick={onLogin}>I already have an account</button>
          </div>
        </div>
        <Preview />
      </section>

      <section id="features" className="landing-section">
        <div className="landing-section-head">
          <h2>Everything your pet needs</h2>
          <p className="muted">One system for the clinic, the shop and the stock room.</p>
        </div>
        <div className="landing-features">
          {FEATURES.map((f) => (
            <div key={f.title} className="card landing-feature">
              <span className="landing-icon"><NavIcon name={f.icon} /></span>
              <h3>{f.title}</h3>
              <p className="muted">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="how" className="landing-section">
        <div className="landing-section-head">
          <h2>How it works</h2>
          <p className="muted">Three steps from sign-up to a happy pet.</p>
        </div>
        <ol className="landing-steps">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="card">
              <span className="landing-step-num">{i + 1}</span>
              <h3>{title}</h3>
              <p className="muted">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="services" className="landing-section">
        <div className="landing-band card">
          <div>
            <h2>Clinic services</h2>
            <p className="muted">Book any of these online with our veterinarians.</p>
            <div className="chips">
              {SERVICES.map((s) => (
                <span key={s} className="chip">{s}</span>
              ))}
            </div>
          </div>
          <div className="landing-band-side">
            <div className="landing-fact"><strong>Pickup or delivery</strong><span className="muted small">Pay at the store or cash on delivery</span></div>
            <div className="landing-fact"><strong>Cancel up to 24 hours ahead</strong><span className="muted small">Or ask the clinic to reschedule</span></div>
            <div className="landing-fact"><strong>Instant notifications</strong><span className="muted small">When an order or visit changes status</span></div>
          </div>
        </div>
      </section>

      <section className="landing-section">
        <div className="landing-final">
          <h2>Ready to book your pet&apos;s next visit?</h2>
          <p>Sign up in under a minute. It&apos;s free.</p>
          <button className="btn landing-cta" onClick={onSignup}>Get started</button>
        </div>
      </section>

      <footer className="landing-footer">
        <span className="brand">🐾 VetCare</span>
        <span className="muted small">Veterinary appointments · Pet supplies · Real-time stock</span>
      </footer>
    </div>
  )
}
