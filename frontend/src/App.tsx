import { useEffect, useMemo, useState } from 'react'
import { countries, flagFor, type Country } from './countries'
import Workspace, { type WorkspaceView } from './Workspace'

type IconName = 'arrow' | 'check' | 'chevron' | 'menu' | 'close' | 'search' | 'spark' | 'layers' | 'file' | 'chart' | 'shield'

function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const paths: Record<IconName, React.ReactNode> = {
    arrow: <><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></>,
    check: <path d="m5 12 4 4L19 7"/>,
    chevron: <path d="m8 10 4 4 4-4"/>,
    menu: <><path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h16"/></>,
    close: <><path d="m6 6 12 12"/><path d="m18 6-12 12"/></>,
    search: <><circle cx="11" cy="11" r="7"/><path d="m16 16 4 4"/></>,
    spark: <path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3Z"/>,
    layers: <><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 16 9 5 9-5"/></>,
    file: <><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/></>,
    chart: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></>,
    shield: <><path d="M12 3 20 6v5c0 5-3.4 8.2-8 10-4.6-1.8-8-5-8-10V6l8-3Z"/><path d="m9 12 2 2 4-5"/></>,
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

const features = [
  { icon: 'search' as IconName, n: '01', title: 'Supplier discovery', text: 'Turn precise requirements into an evidence-backed supplier shortlist.', meta: '24 qualified leads' },
  { icon: 'layers' as IconName, n: '02', title: 'Supplier comparison', text: 'Compare capabilities, source evidence, and missing information in context.', meta: 'Evidence, not guesses' },
  { icon: 'file' as IconName, n: '03', title: 'RFQ builder', text: 'Prepare consistent RFQs with requirements, terms, and recipients connected.', meta: 'Ready in minutes' },
  { icon: 'chart' as IconName, n: '04', title: 'Quote review', text: 'Normalize every cost and preserve the rationale behind each decision.', meta: 'Every total traceable' },
]

const faqs = [
  ['Where does supplier data come from?', 'ProcureAI clearly labels each source. Researched supplier leads retain their evidence links, while synthetic demo data is always marked as an interactive example.'],
  ['How are supplier matches calculated?', 'Matches reflect product and specification evidence—not an unexplained AI score. Any calculated score shows its inputs, weights, and missing data.'],
  ['Does ProcureAI send RFQs automatically?', 'In this prototype, RFQs are prepared for review and download. A document is only marked Sent when delivery has been explicitly confirmed.'],
  ['How are quote totals compared?', 'Goods, discounts, taxes, freight, duties, and other costs remain visible. Unknown charges make a total unresolved rather than silently becoming zero.'],
  ['Where are drafts stored?', 'Evaluation workspace drafts are stored on this device. The interface identifies device-local records honestly so you know what remains after refresh.'],
]

function Mark() {
  return <span className="mark" aria-hidden="true"><i/><i/><i/></span>
}

function AppNav({ openWorkspace, openLogin }: { openWorkspace: () => void; openLogin: () => void }) {
  const [menu, setMenu] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20)
    onScroll()
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  return <header className={`nav ${scrolled ? 'nav-scrolled' : ''}`}>
    <a href="#top" className="brand" aria-label="ProcureAI home"><Mark/><b>Procure</b><span>AI</span></a>
    <nav className="nav-links" aria-label="Main navigation">
      <a href="#product">Product</a><a href="#demo">Demo</a><a href="#pricing">Pricing</a><a href="#faq">FAQ</a>
    </nav>
    <div className="nav-actions"><button className="login-link" onClick={openLogin}>Sign in</button><button className="btn btn-small nav-cta" onClick={openWorkspace}>Open workspace <Icon name="arrow" size={16}/></button></div>
    <button className="menu-btn" aria-label="Toggle navigation" aria-expanded={menu} onClick={() => setMenu(!menu)}><Icon name={menu ? 'close' : 'menu'}/></button>
    {menu && <div className="mobile-menu">
      {['product','demo','pricing','faq'].map(x => <a key={x} href={`#${x}`} onClick={() => setMenu(false)}>{x[0].toUpperCase()+x.slice(1)}</a>)}
      <button className="mobile-signin" onClick={openLogin}>Sign in securely</button><button className="btn" onClick={openWorkspace}>Open workspace <Icon name="arrow"/></button>
    </div>}
  </header>
}

function CountryPicker({ value, onChange }: { value: Country; onChange: (country: Country) => void }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const filtered = countries.filter((country) => `${country.name} ${country.dial}`.toLowerCase().includes(query.toLowerCase()))
  return <div className="country-picker">
    <button type="button" className="country-trigger" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(!open)}>
      <span>{flagFor(value.code)}</span><b>{value.dial}</b><Icon name="chevron" size={15}/>
    </button>
    {open && <div className="country-menu">
      <label><Icon name="search" size={16}/><input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search country or code" aria-label="Search countries"/></label>
      <div role="listbox" aria-label="Countries and dialing codes">
        {filtered.length ? filtered.map((country) => <button type="button" role="option" aria-selected={country.code === value.code} key={country.code} onClick={() => { onChange(country); setOpen(false); setQuery('') }}>
          <span>{flagFor(country.code)}</span><b>{country.name}</b><em>{country.dial}</em>{country.code === value.code && <Icon name="check" size={15}/>}
        </button>) : <p>No countries found</p>}
      </div>
    </div>}
  </div>
}

function LoginFlow({ onClose, onComplete }: { onClose: () => void; onComplete: () => void }) {
  const [method, setMethod] = useState<'phone' | 'email'>('phone')
  const [country, setCountry] = useState(countries.find((item) => item.code === 'IN')!)
  const [value, setValue] = useState('')
  const [step, setStep] = useState<'details' | 'otp'>('details')
  const [otp, setOtp] = useState(['', '', '', '', '', ''])
  const [error, setError] = useState('')
  const [seconds, setSeconds] = useState(30)
  useEffect(() => {
    if (step !== 'otp' || seconds <= 0) return
    const timer = window.setTimeout(() => setSeconds(seconds - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [step, seconds])
  const destination = method === 'phone' ? `${country.dial} ${value}` : value
  const sendCode = (event: React.FormEvent) => {
    event.preventDefault()
    const valid = method === 'phone' ? value.replace(/\D/g, '').length >= 7 : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
    if (!valid) { setError(method === 'phone' ? 'Enter a valid mobile number.' : 'Enter a valid email address.'); return }
    setError(''); setStep('otp'); setSeconds(30)
  }
  const updateOtp = (index: number, next: string) => {
    const digit = next.replace(/\D/g, '').slice(-1)
    const updated = [...otp]; updated[index] = digit; setOtp(updated); setError('')
    if (digit && index < 5) document.getElementById(`otp-${index + 1}`)?.focus()
  }
  const verify = (event: React.FormEvent) => {
    event.preventDefault()
    if (otp.some((digit) => !digit)) { setError('Enter the complete six-digit code.'); return }
    onComplete()
  }
  return <main className="auth-page">
    <button className="auth-close" onClick={onClose} aria-label="Close sign in"><Icon name="close"/></button>
    <div className="auth-aurora aurora-a"/><div className="auth-aurora aurora-b"/>
    <section className="auth-story">
      <a href="#top" className="brand" onClick={(event) => { event.preventDefault(); onClose() }}><Mark/><b>Procure</b><span>AI</span></a>
      <div className="auth-story-copy"><div className="eyebrow"><Icon name="shield" size={14}/><span>SECURE BUYER ACCESS</span></div><h1>One secure step from your <span>next decision.</span></h1><p>Access requirements, supplier evidence, quotes, and decision history from one connected procurement workspace.</p>
        <div className="auth-points"><span><Icon name="check" size={16}/> Password-free verification</span><span><Icon name="check" size={16}/> Buyer-controlled decisions</span><span><Icon name="check" size={16}/> Traceable procurement records</span></div>
      </div>
      <div className="auth-preview"><div><Icon name="chart"/><span><small>QUOTES REVIEWED</small><b>24 this month</b></span></div><div><Icon name="shield"/><span><small>WORKSPACE STATUS</small><b>Secure & ready</b></span></div></div>
    </section>
    <section className="auth-panel">
      <div className="auth-card">
        {step === 'details' ? <>
          <div className="auth-heading"><span>WELCOME TO PROCUREAI</span><h2>Sign in to your workspace</h2><p>We’ll send a one-time verification code. No password needed.</p></div>
          <div className="method-tabs" role="tablist" aria-label="Sign in method">
            <button role="tab" aria-selected={method === 'phone'} onClick={() => { setMethod('phone'); setValue(''); setError('') }}>Phone number</button>
            <button role="tab" aria-selected={method === 'email'} onClick={() => { setMethod('email'); setValue(''); setError('') }}>Email address</button>
          </div>
          <form onSubmit={sendCode} noValidate>
            <label className="field-label" htmlFor="login-value">{method === 'phone' ? 'Mobile number' : 'Work email'}</label>
            {method === 'phone' ? <div className={`phone-field ${error ? 'invalid' : ''}`}><CountryPicker value={country} onChange={setCountry}/><input id="login-value" type="tel" inputMode="tel" autoComplete="tel-national" value={value} onChange={(event) => setValue(event.target.value)} placeholder="98765 43210" aria-describedby={error ? 'login-error' : undefined}/></div> :
              <div className={`email-field ${error ? 'invalid' : ''}`}><span>@</span><input id="login-value" type="email" autoComplete="email" value={value} onChange={(event) => setValue(event.target.value)} placeholder="you@company.com" aria-describedby={error ? 'login-error' : undefined}/></div>}
            {error && <p className="field-error" id="login-error">{error}</p>}
            <button className="btn auth-submit" type="submit">Send verification code <Icon name="arrow"/></button>
          </form>
          <p className="auth-terms">By continuing, you agree to the Terms of Use and Privacy Policy.</p>
        </> : <>
          <button className="auth-back" onClick={() => { setStep('details'); setOtp(['','','','','','']); setError('') }}><Icon name="arrow" size={16}/> Back</button>
          <div className="otp-icon"><Icon name="shield" size={28}/></div>
          <div className="auth-heading otp-heading"><span>OTP VERIFICATION</span><h2>Check your {method === 'phone' ? 'phone' : 'email'}</h2><p>We sent a six-digit code to <b>{destination}</b></p></div>
          <form onSubmit={verify}>
            <div className="otp-inputs" aria-label="Six-digit verification code">{otp.map((digit, index) => <input id={`otp-${index}`} key={index} value={digit} onChange={(event) => updateOtp(index, event.target.value)} onKeyDown={(event) => { if (event.key === 'Backspace' && !digit && index > 0) document.getElementById(`otp-${index - 1}`)?.focus() }} inputMode="numeric" autoComplete={index === 0 ? 'one-time-code' : 'off'} maxLength={1} aria-label={`Digit ${index + 1}`}/>)}</div>
            {error && <p className="field-error otp-error">{error}</p>}
            <button className="btn auth-submit" type="submit">Verify and continue <Icon name="arrow"/></button>
          </form>
          <div className="resend">{seconds > 0 ? <span>Resend code in <b>0:{String(seconds).padStart(2, '0')}</b></span> : <button onClick={() => { setSeconds(30); setOtp(['','','','','','']) }}>Resend verification code</button>}</div>
          <p className="demo-code"><Icon name="spark" size={14}/> Demo mode: enter any six-digit code</p>
        </>}
      </div>
      <div className="auth-security"><Icon name="shield" size={15}/> Protected with one-time verification</div>
    </section>
  </main>
}

function OrbitalVisual({ onOpenQuotes }: { onOpenQuotes: () => void }) {
  return <div className="visual" aria-label="Holographic quote comparison preview">
    <div className="aurora-flow flow-one"/><div className="aurora-flow flow-two"/><div className="aurora-flow flow-three"/>
    <div className="constellation"><i/><i/><i/><i/><i/><i/></div>
    <div className="float-chip chip-a"><span className="pulse"/> Live sourcing event</div>
    <div className="float-chip chip-b"><Icon name="spark" size={14}/> AI analysis complete</div>
    <div className="requirement-glass">
      <div className="req-top"><span><Icon name="file" size={15}/> REQUIREMENT</span><em>ACTIVE</em></div>
      <strong>Industrial bearings</strong>
      <p>Deep groove · Grade 100Cr6</p>
      <div className="req-stats"><span><small>QUANTITY</small><b>100 units</b></span><span><small>DESTINATION</small><b>Mumbai</b></span></div>
      <div className="req-progress"><i/><span>3 suppliers matched</span></div>
    </div>
    <div className="quote-glass">
      <div className="glass-head"><div><span>QUOTE COMPARISON</span><strong>REQ-1028</strong></div><span className="live">LIVE</span></div>
      <div className="quote-labels"><span>SUPPLIER</span><span>TOTAL PAYABLE</span></div>
      <div className="quote-row"><span><i className="avatar a">A</i><b>Atlas Industrial</b></span><strong>₹11,500</strong></div>
      <div className="quote-row winner"><span><i className="avatar b">B</i><b>Nova Supply Co.</b></span><span><em>LOWEST</em><strong>₹10,800</strong></span></div>
      <div className="glass-foot"><span><Icon name="shield" size={15}/> All costs verified</span><button onClick={onOpenQuotes} aria-label="Open quote comparison"><Icon name="arrow" size={16}/></button></div>
    </div>
    <div className="decision-glass"><i><Icon name="check" size={16}/></i><span><small>RECOMMENDED</small><b>Nova Supply Co.</b><em>₹700 lower total cost</em></span></div>
  </div>
}

function Showcase({ onOpenWorkspace }: { onOpenWorkspace: () => void }) {
  const [tab, setTab] = useState(3)
  const [freight, setFreight] = useState(1500)
  const aTotal = 10000 + freight
  const bTotal = 10800
  const steps = ['Requirement', 'Discover', 'Compare', 'Review']
  return <section className="section showcase-wrap" id="demo">
    <div className="section-kicker"><span/>INTERACTIVE PRODUCT TOUR</div>
    <div className="section-intro center"><h2>One requirement. Every decision <span>connected.</span></h2><p>See how ProcureAI carries context from discovery to a documented award.</p></div>
    <div className="showcase">
      <div className="showcase-top">
        <div className="window-dots"><i/><i/><i/></div>
        <div className="demo-label"><span/> INTERACTIVE DEMO</div>
      </div>
      <div className="demo-shell">
        <aside className="demo-side"><Mark/><div className="demo-side-icons"><i className="active"/><i/><i/><i/></div><div className="user-dot"/></aside>
        <div className="demo-main">
          <div className="demo-heading"><div><span>REQ-1028 · SOURCING</span><h3>High-precision industrial bearings</h3></div><button onClick={onOpenWorkspace}><span/> Live workspace</button></div>
          <div className="tabs" role="tablist" aria-label="Procurement stages">
            {steps.map((x,i) => <button key={x} role="tab" aria-selected={tab===i} onClick={() => setTab(i)}><i>{i < tab ? <Icon name="check" size={13}/> : i+1}</i>{x}</button>)}
          </div>
          {tab === 0 && <div className="stage-panel req-panel"><div><span>PRODUCT</span><strong>Deep groove ball bearing</strong></div><div><span>QUANTITY</span><strong>100 units</strong></div><div><span>DELIVER TO</span><strong>Mumbai, India</strong></div><div><span>REQUIRED BY</span><strong>30 Jun 2026</strong></div></div>}
          {tab === 1 && <div className="stage-panel supplier-list">{['Atlas Industrial','Nova Supply Co.','Kinetic Components'].map((x,i)=><div key={x}><i className={`avatar ${i?'b':'a'}`}>{x[0]}</i><span><strong>{x}</strong><small>{i===2?'Limited evidence':'Specification evidence available'}</small></span><button>{i===2?'Review':'Shortlisted'}</button></div>)}</div>}
          {tab === 2 && <div className="stage-panel compare-mini"><div/><div><b>Atlas</b><small>India</small></div><div><b>Nova</b><small>Singapore</small></div>{['Specification match','Evidence available','Delivery estimate'].map((x,i)=><><span key={x}>{x}</span><strong>{i===2?'12 days':'Verified'}</strong><strong>{i===2?'9 days':'Verified'}</strong></>)}</div>}
          {tab === 3 && <div className="review-grid">
            <div className="comparison">
              <div className="comparison-head"><div><span>QUOTE EVALUATION</span><h4>Cost comparison</h4></div><span>INR · 100 UNITS</span></div>
              <div className={`supplier-quote ${aTotal < bTotal ? 'best' : ''}`}>
                <div className="supplier-name"><i className="avatar a">A</i><div><b>Atlas Industrial</b><span>Quote A-448 · Rev 2</span></div>{aTotal < bTotal && <em>LOWEST COST</em>}</div>
                <div className="math"><span>Goods<strong>₹10,000</strong></span><span>Freight<strong>₹{freight.toLocaleString('en-IN')}</strong></span><span>Total payable<strong>₹{aTotal.toLocaleString('en-IN')}</strong></span></div>
              </div>
              <div className={`supplier-quote ${bTotal < aTotal ? 'best' : ''}`}>
                <div className="supplier-name"><i className="avatar b">B</i><div><b>Nova Supply Co.</b><span>Quote N-127 · Rev 1</span></div>{bTotal < aTotal && <em>LOWEST COST</em>}</div>
                <div className="math"><span>Goods<strong>₹10,800</strong></span><span>Freight<strong>Included</strong></span><span>Total payable<strong>₹10,800</strong></span></div>
              </div>
            </div>
            <div className="scenario">
              <span className="scenario-tag"><Icon name="spark" size={14}/> TRY A SCENARIO</span>
              <h4>Change Atlas freight</h4><p>Watch the cost ranking update instantly.</p>
              <label>Freight charge <output>₹{freight.toLocaleString('en-IN')}</output></label>
              <input aria-label="Atlas freight charge" type="range" min="0" max="2000" step="100" value={freight} onChange={e=>setFreight(Number(e.target.value))}/>
              <div className="presets"><button className={freight===1500?'on':''} onClick={()=>setFreight(1500)}>₹1,500</button><button className={freight===500?'on':''} onClick={()=>setFreight(500)}>₹500</button><button className={freight===0?'on':''} onClick={()=>setFreight(0)}>Included</button></div>
              <div className="result"><span>{aTotal < bTotal ? 'Atlas is now lower by' : 'Nova is lower by'}</span><strong>₹{Math.abs(aTotal-bTotal).toLocaleString('en-IN')}</strong></div>
            </div>
          </div>}
        </div>
      </div>
    </div>
  </section>
}

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspaceView | null>(null)
  const [login, setLogin] = useState(false)
  const [faq, setFaq] = useState(0)
  const [feature, setFeature] = useState(0)
  const plans = useMemo(() => ['Supplier discovery','Requirement workspace','RFQ preparation','Quote cost normalization','Decision history'], [])
  if (login) return <LoginFlow onClose={() => setLogin(false)} onComplete={() => { setLogin(false); setWorkspace('dashboard') }}/>
  if (workspace) return <Workspace initialView={workspace} close={() => setWorkspace(null)}/>
  const openWorkspace = () => { setWorkspace('dashboard'); window.scrollTo(0,0) }
  const openFeature = (target: WorkspaceView) => { setWorkspace(target); window.scrollTo(0,0) }
  return <div id="top">
    <AppNav openWorkspace={openWorkspace} openLogin={() => setLogin(true)}/>
    <main>
      <section className="hero">
        <div className="hero-glow"/><div className="particles"/><div className="hero-copy">
          <div className="eyebrow"><Icon name="spark" size={14}/><span>THE INTELLIGENT SOURCING WORKSPACE</span></div>
          <h1>Find suppliers.<br/>Compare quotes.<br/><span>Buy with confidence.</span></h1>
          <p>Take one requirement from supplier discovery to a documented buying decision—all in one intelligent workspace.</p>
          <div className="hero-actions"><button className="btn" onClick={openWorkspace}>Open workspace <Icon name="arrow"/></button><a className="btn btn-secondary" href="#demo"><span className="play">▶</span> Explore demo</a></div>
          <div className="hero-proof"><span><Icon name="check" size={15}/> Evidence-backed</span><span><Icon name="check" size={15}/> Fully traceable</span><span><Icon name="check" size={15}/> Built for buyers</span></div>
        </div>
        <OrbitalVisual onOpenQuotes={() => openFeature('quotes')}/>
      </section>

      <section className="roles"><span>BUILT FOR MODERN PROCUREMENT TEAMS</span><div>{['Strategic Buyers','Sourcing Analysts','Procurement Leaders','Category Managers'].map((x,i)=><b key={x}><i className={`role-mark r${i}`}/>{x}</b>)}</div></section>

      <section className="section" id="product">
        <div className="section-kicker"><span/>ONE CONNECTED WORKFLOW</div>
        <div className="section-intro"><h2>From requirement to decision,<br/><span>without losing context.</span></h2><p>Purpose-built tools that keep evidence, costs, and decisions connected at every step.</p></div>
        <div className="feature-grid">{features.map((f,i)=><button className={`feature-card ${feature===i?'selected':''}`} key={f.title} onClick={()=>{setFeature(i);openFeature((['discovery','comparison','rfq-builder','quotes'] as WorkspaceView[])[i])}}>
          <div className="feature-top"><i><Icon name={f.icon}/></i><span>{f.n}</span></div><h3>{f.title}</h3><p>{f.text}</p>
          <div className={`mini-visual mini-${i}`}>{i===0?<><span/><span/><span/></>:i===1?<><i/><i/><i/></>:i===2?<><b/><b/><b/></>:<><em/><em/></>}</div>
          <div className="feature-meta"><span>{f.meta}</span><Icon name="arrow" size={16}/></div>
        </button>)}</div>
      </section>

      <Showcase onOpenWorkspace={openWorkspace}/>

      <section className="section voices">
        <div className="section-kicker"><span/>DESIGNED AROUND THE BUYER</div>
        <div className="section-intro"><h2>Clarity at every <span>decision point.</span></h2><p>A workflow shaped around how professional procurement teams actually work.</p></div>
        <div className="principles">{[
          ['“Every number has a source. Every selection has a reason.”','TRACEABLE BY DESIGN','See the quote revision, cost basis, and buyer rationale behind a decision.'],
          ['“Unknown is not zero—and a suggestion is not a decision.”','HONEST BY DEFAULT','Missing costs remain visible and every AI suggestion waits for buyer review.'],
          ['“The original requirement stays at the center of every comparison.”','CONTEXT PRESERVED','Specifications, quantities, and terms remain aligned from discovery to award.']
        ].map((q,i)=><article key={q[1]}><span>0{i+1}</span><blockquote>{q[0]}</blockquote><div><b>{q[1]}</b><p>{q[2]}</p></div></article>)}</div>
      </section>

      <section className="section pricing" id="pricing">
        <div className="pricing-copy"><div className="section-kicker"><span/>START EXPLORING</div><h2>A complete sourcing workflow.<br/><span>Ready to explore.</span></h2><p>Experience ProcureAI with a preloaded procurement scenario. No setup, no credit card, no invented promises.</p>
          <ul>{plans.map(x=><li key={x}><Icon name="check" size={15}/>{x}</li>)}</ul></div>
        <div className="plan-card"><div className="plan-head"><div><span>PROCUREAI</span><h3>Demo workspace</h3></div><i><Icon name="spark"/></i></div><p>Explore the connected buyer journey with realistic sample data.</p><div className="plan-price"><strong>Free</strong><span>Interactive evaluation access</span></div><button className="btn" onClick={openWorkspace}>Open demo workspace <Icon name="arrow"/></button><small><Icon name="shield" size={15}/> Your demo records stay on this device</small></div>
      </section>

      <section className="section faq" id="faq">
        <div className="faq-intro"><div className="section-kicker"><span/>QUESTIONS, ANSWERED</div><h2>Built on clarity,<br/><span>not black boxes.</span></h2><p>What procurement teams should know before opening the workspace.</p><a href="#footer">Visit help center <Icon name="arrow" size={16}/></a></div>
        <div className="accordion">{faqs.map((x,i)=><div className={faq===i?'open':''} key={x[0]}><button aria-expanded={faq===i} onClick={()=>setFaq(faq===i?-1:i)}><span>0{i+1}</span><b>{x[0]}</b><i><Icon name="chevron"/></i></button>{faq===i&&<p>{x[1]}</p>}</div>)}</div>
      </section>

      <section className="final-cta"><div className="cta-orb"/><div className="section-kicker"><span/>YOUR NEXT DECISION STARTS HERE</div><h2>Source smarter.<br/><span>Decide with confidence.</span></h2><p>Open the workspace and take a requirement all the way to a traceable buying decision.</p><button className="btn" onClick={openWorkspace}>Open workspace <Icon name="arrow"/></button></section>
    </main>
    <footer id="footer"><div className="footer-main"><div><a href="#top" className="brand"><Mark/><b>Procure</b><span>AI</span></a><p>The intelligent sourcing workspace for modern procurement teams.</p></div><div><b>PRODUCT</b><a href="#product">Features</a><a href="#demo">Interactive demo</a><a href="#pricing">Pricing</a></div><div><b>RESOURCES</b><a href="#faq">Help & FAQ</a><a href="#demo">Workflow guide</a><a href="#faq">Data sources</a></div><div><b>WORKSPACE</b><button onClick={openWorkspace}>Open workspace</button><button onClick={()=>document.querySelector('#demo')?.scrollIntoView({behavior:'smooth'})}>Explore demo</button></div></div><div className="footer-bottom"><span>© 2026 ProcureAI. Built for informed decisions.</span><span>Privacy · Terms</span></div></footer>
  </div>
}
