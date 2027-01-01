import { useLayoutEffect } from 'react'
import { loadArabicFont } from './nahj'
import { themes } from './themes'
import './guide.css'

const topics = [
  ['find', 'جست‌وجو', 'M16 10a6 6 0 1 1-12 0 6 6 0 1 1 12 0m-2 5 6 6'],
  ['move', 'ورق زدن', 'M4 12h16m-5-5 5 5-5 5M9 7l-5 5 5 5'],
  ['meaning', 'معنی', 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14'],
  ['note', 'توضیح', 'M4 4h16v13H9l-5 4zm4 5h8m-8 4h4'],
  ['context', 'سیر سخن', 'M9 6h11M9 12h11M9 18h11M4 6h.1M4 12h.1M4 18h.1'],
  ['look', 'رنگ و نصب', 'M12 3a9 9 0 1 0 0 18c2 0 2-2 1-3s0-3 2-3h3a3 3 0 0 0 3-3c0-5-4-9-9-9M7.500 11h.1M11 7.500h.1M15.500 8.500h.1'],
] as const
/** بخش‌های راهنما؛ topics فهرست بالای آن است. */
export type GuideTopic = (typeof topics)[number][0] | 'topics'

type Motion = 'tap' | 'up' | 'down' | 'right' | 'left'
function Gesture({ motion, label }: { motion: Motion; label: string }) {
  const turn = { tap: 0, right: 0, left: 180, up: -90, down: 90 }[motion]
  return (
    <div className="gesture">
      <svg viewBox="0 0 110 86" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {/* فلشِ رو به پایین کنار دست است، وگرنه خود دست آن را می‌پوشاند. */}
        <g transform={`${motion === 'down' ? 'translate(-20 2) ' : ''}rotate(${turn} 55 38)`}>
          {motion === 'tap' ? <circle cx="55" cy="38" r="13" opacity=".5" /> :
            <path d="M37 38h38m-9-9 9 9-9 9" strokeDasharray="3 4 3 4 3 4 30" />}
        </g>
        <g transform={motion === 'right' ? 'translate(-23 0)' : motion === 'left' ? 'translate(23 0)' : motion === 'up' ? 'translate(0 11)' : motion === 'down' ? 'translate(6 -8)' : ''}>
          <circle cx="55" cy="38" r="7" stroke="none" fill="currentColor" opacity=".2" />
          <path fill="var(--bg)" d="M52 56V39a3 3 0 0 1 6 0v12q5-4 7 1 5-2 6 2 6-1 6 5v5q0 7-5 10H55L44 61q-3-7 4-5l4 4z"/>
        </g>
      </svg>
      <span>{label}</span>
    </div>
  )
}

/** فقط بالا و پایین می‌رود؛ scrollIntoView گاهی صفحه را به پهلو هم جابه‌جا می‌کرد. */
function goTo(id: string, behavior: ScrollBehavior) {
  const target = document.getElementById(id)
  if (!target) return
  target.focus({ preventScroll: true })
  const top = target.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(target).scrollMarginTop)
  scrollTo({ top, behavior })
}

/** topic: بخشی که راهنما از همان‌جا باز می‌شود */
export function Guide({ topic, onClose }: { topic?: string; onClose: () => void }) {
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
    if (topic) goTo(topic, 'instant')
    loadArabicFont().catch(() => {})
  }, [topic])
  const jump = (id: string) => goTo(id, matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth')
  return (
    <main className="guide">
      <header>
        <button type="button" onClick={onClose} aria-label="بازگشت">
          <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"/></svg>
        </button>
        <h1>راهنمای نهج‌البلاغه یسر</h1>
      </header>
      <nav id="topics" tabIndex={-1} aria-label="فهرست راهنما">
        {topics.map(([id, title, path]) => (
          <button type="button" key={id} onClick={() => jump(id)}>
            <svg viewBox="0 0 24 24" width="23" height="23" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>
            {title}
          </button>
        ))}
      </nav>
      <section id="find" tabIndex={-1}>
        <h2>چطور متنی را پیدا کنم؟</h2>
        <p>نهج‌البلاغه سه بخش دارد: خطبه‌ها، نامه‌ها و حکمت‌ها. در صفحهٔ اول، نام هر بخش را بزن تا فهرستش بیاید. یا در کادر جست‌وجو بنویس:</p>
        <dl>
          <dt>خطبه ۲۷</dt><dd>خطبهٔ جهاد</dd>
          <dt>۲۷</dt><dd>خطبه، نامه و حکمت شمارهٔ ۲۷</dd>
          <dt>شقشقیه</dt><dd>نام معروف بعضی خطبه‌ها و نامه‌ها</dd>
          <dt>اغزوهم</dt><dd>عبارت عربی، حتی بدون اعراب</dd>
          <dt>فرصت</dt><dd>جست‌وجو در معنی‌ها، بخش‌ها و پرسش‌ها</dd>
        </dl>
      </section>
      <section id="move" tabIndex={-1}>
        <h2>ورق زدن و ادامهٔ خواندن</h2>
        <div className="guide-demo"><Gesture motion="tap" label="لمس سمت راست، قبلی" /><Gesture motion="tap" label="لمس سمت چپ، بعدی" /></div>
        <p>هر متن به تکه‌های کوتاهی به نام «فراز» تقسیم شده که هر کدام یک حرف کامل است. شماره‌گذاری فرازها از خود برنامه است، نه از کتاب.</p>
        <p>جای خالیِ سمت چپ را لمس کن تا صفحهٔ بعد بیاید و سمت راست را تا صفحهٔ قبل. لمس وسط ورق نمی‌زند. می‌توانی صفحه را هم بکشی: به راست برای بعدی و به چپ برای قبلی. اگر معنی یا توضیحی باز باشد، لمس اول آن را می‌بندد.</p>
        <p>«…» یعنی فراز ادامه دارد. برای رفتن به فرازی دیگر، نام متن را در بالای صفحه بزن و شمارهٔ فراز را وارد کن. متن که تمام شد، باز هم ورق بزن تا متن بعد بیاید.</p>
        <p>با ورق زدن، جای خواندنت ذخیره می‌شود. دفعهٔ بعد از «ادامهٔ خواندن» زیر جست‌وجو وارد شو. سه جای آخر می‌ماند؛ آن را به راست بکش تا جای قبلی بیاید.</p>
        <p>برای نگه داشتن یک فراز، نام متن را در بالای صفحه بزن و «نشان کردن» را انتخاب کن. فراز در منوی صفحهٔ اول، در «نشان‌شده»، می‌ماند و همان‌جا می‌توانی زیرش یادداشت بنویسی.</p>
      </section>
      <section id="meaning" tabIndex={-1}>
        <h2>معنی کلمه یا کل فراز</h2>
        <div className="guide-demo"><Gesture motion="tap" label="لمس کلمه" /><Gesture motion="down" label="جای خالی را پایین بکش" /></div>
        <p>روی کلمه بزن تا معنی‌اش را ببینی. گاهی چند کلمه با هم یک معنی دارند. با لمس دوباره، معنی بسته می‌شود.</p>
        <p>همراه معنی بعضی کلمه‌ها، ریشه و نکتهٔ لغوی‌شان هم پایین صفحه می‌آید.</p>
        <p>برای خواندن معنی روان، جای خالی را پایین بکش. اگر چند فراز در صفحه باشد، معنی همه با شماره می‌آید. برای معنی فقط یک فراز، شمارهٔ پایان همان فراز را پایین بکش.</p>
        <p>نوشتهٔ کم‌رنگ‌تر، سخن راوی یا سید رضی، گردآورندهٔ نهج‌البلاغه، است، نه سخن امام.</p>
      </section>
      <section id="note" tabIndex={-1}>
        <h2>توضیح و نمودار</h2>
        <div className="guide-demo">
          <div className="guide-phrase"><span lang="ar">لِبَاسُ التَّقۡوَى</span><i className="dot-explain" /></div>
          <Gesture motion="up" label="عبارت را بالا بکش" />
        </div>
        <p><i className="dot-explain" /> نقطهٔ رنگی زیر عبارت یعنی توضیح دارد: منظور یک تشبیه، ماجرای پشت جمله یا معرفی یک نام.</p>
        <p><i className="dot-chart" /> نقطهٔ بنفش یعنی عبارت در نمودار یک مفهوم است، مثل تقوا، دنیا یا عدالت. بالا بکش و مثلاً «نمودار تقوا» را بزن. بخش‌ها با لمس باز و بسته می‌شوند و از هر خانه می‌توانی به فرازش بروی. نمودار با یک انگشت جابه‌جا و با دو انگشت بزرگ و کوچک می‌شود. همهٔ نمودارها در منوی صفحهٔ اول هم هست.</p>
        <p>بیشتر بالا بکش تا توضیح با نشانی کتاب تمام‌صفحه شود. برای برگشت، پایین بکش یا اطراف متن را لمس کن.</p>
      </section>
      <section id="context" tabIndex={-1}>
        <h2>این فراز کجای سخن است؟</h2>
        <div className="guide-demo"><div className="gesture guide-info"><b aria-hidden="true">ⓘ</b><span>کنار نام متن را بزن</span></div><Gesture motion="up" label="جای خالی را بالا بکش" /></div>
        <p>در فهرست، نشان ⓘ کنار خطبه یا نامه را بزن تا ماجرا، سیر سخن و پرسش‌ها را ببینی. هر بخش را لمس کن تا از همان‌جا بخوانی.</p>
        <p>هنگام خواندن خطبه و نامهٔ بلند، جای خالی را بالا بکش تا ببینی این فراز در کدام بخش است و به بخش قبل چه ربطی دارد. بیشتر بالا بکش تا بخش‌های کناری را هم ببینی.</p>
      </section>
      <section id="look" tabIndex={-1}>
        <h2>رنگ، اندازهٔ نوشته و نصب</h2>
        <div className="guide-demo">{themes.map((t) => <span className="guide-swatch" key={t.id} style={{color:t.ink, background:t.bg}}>{t.name}</span>)}</div>
        <p>در صفحهٔ اول، از نشان پالت بالا سمت چپ، رنگ و اندازهٔ نوشته را انتخاب کن. صدای لمس را هم از همان‌جا می‌توانی خاموش کنی.</p>
        <p>برای نصب، در صفحهٔ اول یا منوی بالای آن «نصب روی گوشی» را بزن. اگر با یک لمس نصب نشود، همان‌جا راهش را می‌گوید. برنامهٔ نصب‌شده بعد از اولین باز شدن، بدون اینترنت هم کار می‌کند.</p>
      </section>
      <button type="button" className="guide-top" onClick={() => jump('topics')}>برگشت به فهرست راهنما ↑</button>
    </main>
  )
}
