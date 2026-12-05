import { ApplicationRef, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Dialog } from '@angular/cdk/dialog';
import { HyMotion } from '@hyalo/angular/motion';
import { provideHyalo } from '@hyalo/angular/core';
import {
  HyActivityBlock,
  HyDashboardBlock,
  HyFeatureBlock,
  HyFilterToolbarBlock,
  HyHeroBlock,
  HyPricingBlock,
  HyProductBlock,
  HyTestimonialsBlock,
} from './blocks';
import { HyAuthBlock, HyBookingBlock, HySettingsBlock } from './forms';
import { HyOrderTrackerBlock, HyTransferBlock, HyWalletBlock } from './mobile';

type Inputs = Record<string, unknown>;
const render = async <T>(type: Type<T>, inputs: Inputs = {}) => {
  const fixture = TestBed.createComponent(type);
  for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
};
const text = (root: ParentNode, selector: string) =>
  root.querySelector(selector)?.textContent?.trim();
const labels = (root: HTMLElement) =>
  [...root.querySelectorAll('hy-field label, label')].map((label) =>
    label.textContent?.replace('*', '').trim(),
  );
const plan = {
  id: 'pro',
  name: 'Pro',
  description: '',
  monthly: 10,
  annual: 100,
  features: [],
  href: '#',
};

describe('block localization', () => {
  it('keeps the English text by default', async () => {
    expect(text(await render(HyHeroBlock, { heading: 'H', actionHref: '#' }), 'a')).toBe(
      'Get started',
    );
    const pricing = await render(HyPricingBlock, { plans: [plan] });
    expect(text(pricing, 'h2')).toBe('Plans for your next chapter');
    expect(pricing.querySelector('.billing')?.getAttribute('aria-label')).toBe('Billing period');
    expect(text(pricing, 'hy-card a')).toBe('Choose Pro');
    expect(text(await render(HyFeatureBlock, { features: [] }), 'h2')).toBe(
      'Built for the way you work',
    );
    expect(text(await render(HyTestimonialsBlock, { items: [] }), 'h2')).toBe(
      'Trusted by thoughtful teams',
    );
    expect(
      text(await render(HyProductBlock, { heading: 'P', price: '1', actionHref: '#' }), 'a'),
    ).toBe('View product');
    expect(
      (await render(HyDashboardBlock, { maxHeight: '10rem' }))
        .querySelector('.main')
        ?.getAttribute('aria-label'),
    ).toBe('Dashboard content');
    expect(text(await render(HyActivityBlock, { items: [] }), 'h2')).toBe('Recent activity');
    const auth = await render(HyAuthBlock);
    expect(text(auth, 'h2')).toBe('Welcome back');
    expect(labels(auth)).toEqual(expect.arrayContaining(['Email', 'Password']));
    expect(auth.querySelector('[hySuffix]')?.getAttribute('aria-label')).toBe('Show password');
    expect(text(auth, 'button[type="submit"]')).toBe('Sign in');
    const booking = await render(HyBookingBlock);
    expect(labels(booking)).toEqual(
      expect.arrayContaining(['Date', 'Time', 'Guests', 'Iranian mobile']),
    );
    expect(booking.textContent).toContain('Local time in Asia/Tehran');
    expect(text(booking, 'aside h3')).toBe('Booking summary');
    expect(text(booking, 'aside p')).toBe(
      'The application confirms availability and final pricing.',
    );
    const settings = await render(HySettingsBlock);
    expect(labels(settings)).toEqual(
      expect.arrayContaining(['Workspace name', 'Teams', 'Workspace documents']),
    );
    expect(text(settings, 'button[type="submit"]')).toBe('Save settings');
    const wallet = await render(HyWalletBlock, {
      accounts: [{ id: 'a', label: 'A', balance: Number.NaN, currency: 'USD' }],
    });
    expect(text(wallet, 'h2')).toBe('Wallet');
    expect(text(wallet, '.balance')).toBe('Unavailable');
    expect(text(await render(HyTransferBlock), 'h2')).toBe('Send money');
  });

  it('uses Persian text under a fa Hyalo locale', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ locale: 'fa' })] });
    expect(text(await render(HyHeroBlock, { heading: 'H', actionHref: '#' }), 'a')).toBe(
      'شروع کنید',
    );
    const pricing = await render(HyPricingBlock, { plans: [plan] });
    expect(text(pricing, '.billing button')).toBe('ماهانه');
    expect(text(pricing, 'hy-card a')).toBe('انتخاب Pro');
    expect(text(await render(HyActivityBlock, { items: [] }), 'h2')).toBe('فعالیت‌های اخیر');
    const auth = await render(HyAuthBlock);
    expect(labels(auth)).toEqual(expect.arrayContaining(['ایمیل', 'رمز عبور']));
    const toggle = auth.querySelector<HTMLButtonElement>('[hySuffix]')!;
    expect(toggle.getAttribute('aria-label')).toBe('نمایش رمز عبور');
    toggle.click();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(toggle.getAttribute('aria-label')).toBe('پنهان کردن رمز عبور');
    expect(text(auth, 'button[type="submit"]')).toBe('ورود');
    const booking = await render(HyBookingBlock);
    expect(labels(booking)).toEqual(expect.arrayContaining(['تاریخ', 'ساعت', 'تعداد مهمان']));
    expect(booking.textContent).toContain('به وقت Asia/Tehran');
    expect(text(booking, 'aside h3')).toBe('خلاصهٔ رزرو');
    const settings = await render(HySettingsBlock);
    expect(text(settings, 'h2')).toBe('تنظیمات فضای کار');
    expect(text(settings, 'button[type="submit"]')).toBe('ذخیرهٔ تنظیمات');
    const wallet = await render(HyWalletBlock, {
      accounts: [{ id: 'a', label: 'A', balance: Number.NaN, currency: 'USD' }],
    });
    expect(text(wallet, '.balance')).toBe('در دسترس نیست');
    const transfer = await render(HyTransferBlock, { state: 'loading' });
    expect(text(transfer, 'h2')).toBe('انتقال پول');
    expect(text(transfer, '[role="status"]')).toBe('در حال انتقال');
    TestBed.inject(HyMotion).setReduced(true);
    await render(HyOrderTrackerBlock, { steps: [], loading: true, error: 'x', open: true });
    const sheet = document.querySelector<HTMLElement>('.cdk-dialog-container')!;
    expect(text(sheet, 'h2')).toBe('پیگیری سفارش');
    expect(text(sheet, '[role="status"]')).toBe('در حال به‌روزرسانی سفارش');
    expect(
      [...sheet.querySelectorAll('button')].map((button) => button.textContent?.trim()),
    ).toContain('تلاش دوباره');
    TestBed.inject(Dialog).closeAll();
    TestBed.inject(HyMotion).setReduced(null);
  });

  it('lets explicit inputs and labels win', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ locale: 'fa' })] });
    expect(
      text(await render(HyPricingBlock, { plans: [plan], actionLabel: 'خرید' }), 'hy-card a'),
    ).toBe('خرید Pro');
    const auth = await render(HyAuthBlock, { heading: 'سلام', labels: { signIn: 'بزن بریم' } });
    expect(text(auth, 'h2')).toBe('سلام');
    expect(text(auth, 'button[type="submit"]')).toBe('بزن بریم');
    expect(text(await render(HyBookingBlock, { summary: 'یادداشت' }), 'aside p')).toBe('یادداشت');
    expect(
      text(await render(HyWalletBlock, { accounts: [], emptyLabel: 'خالی' }), 'section > p'),
    ).toBe('خالی');
    expect(
      text(await render(HyHeroBlock, { heading: 'H', actionHref: '#', locale: 'en' }), 'a'),
    ).toBe('Get started');
  });

  it.each(['', 'not a locale!'])('falls back to English for the locale %j', async (locale) => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ locale })] });
    const wallet = await render(HyWalletBlock, {
      locale,
      accounts: [{ id: 'a', label: 'A', balance: 5, currency: 'USD' }],
    });
    expect(text(wallet, '.balance')).toBe('$5.00');
    expect(text(wallet, 'h2')).toBe('Wallet');
    const booking = await render(HyBookingBlock, {
      locale,
      value: { date: '2026-01-02', time: '', guests: 1, phone: '' },
    });
    expect(text(booking, 'aside h3')).toBe('Booking summary');
    expect(booking.querySelector<HTMLInputElement>('hy-date-picker input')?.value).toBeTruthy();
    const pricing = await render(HyPricingBlock, { locale, plans: [plan] });
    expect(text(pricing, 'h2')).toBe('Plans for your next chapter');
    const transfer = await render(HyTransferBlock, { locale });
    expect(text(transfer, 'h2')).toBe('Send money');
    expect(
      (await render(HyFilterToolbarBlock, { fields: [], locale })).querySelector(
        '[aria-label="Filter results"]',
      ),
    ).not.toBeNull();
  });

  it('covers the rest of the Persian text', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ locale: 'fa' })] });
    expect(text(await render(HyFeatureBlock, { features: [] }), 'h2')).toBe(
      'ساخته‌شده برای روش کار شما',
    );
    expect(text(await render(HyTestimonialsBlock, { items: [] }), 'h2')).toBe(
      'مورد اعتماد تیم‌های حرفه‌ای',
    );
    expect(
      text(await render(HyProductBlock, { heading: 'P', price: '1', actionHref: '#' }), 'a'),
    ).toBe('مشاهدهٔ محصول');
    expect(
      (await render(HyDashboardBlock, { maxHeight: '10rem' }))
        .querySelector('.main')
        ?.getAttribute('aria-label'),
    ).toBe('محتوای داشبورد');
    expect(
      (await render(HyFilterToolbarBlock, { fields: [] })).querySelector(
        '[aria-label="فیلتر نتایج"]',
      ),
    ).not.toBeNull();
    const pricing = await render(HyPricingBlock, { plans: [plan] });
    expect(text(pricing, 'h2')).toBe('طرحی برای قدم بعدی شما');
    expect(pricing.querySelector('.billing')?.getAttribute('aria-label')).toBe('دورهٔ پرداخت');
    expect(
      [...pricing.querySelectorAll('.billing button')].map((button) => button.textContent?.trim()),
    ).toEqual(['ماهانه', 'سالانه']);
    const verify = await render(HyAuthBlock, { verify: true, pending: true });
    expect(labels(verify)).toEqual(expect.arrayContaining(['کد تأیید']));
    expect(text(verify, 'button[type="submit"]')).toBe('لطفاً صبر کنید');
    expect(text(await render(HyAuthBlock, { verify: true }), 'button[type="submit"]')).toBe(
      'تأیید کد',
    );
    const booking = await render(HyBookingBlock);
    expect(text(booking, 'h2')).toBe('رزرو مشاوره');
    expect(labels(booking)).toEqual(expect.arrayContaining(['شمارهٔ موبایل ایران']));
    expect(text(booking, 'aside p:nth-of-type(2)')).toBe(
      'تاریخ را انتخاب کنید · ساعت را انتخاب کنید',
    );
    expect(text(booking, 'button[type="submit"]')).toBe('درخواست رزرو');
    booking.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await TestBed.inject(ApplicationRef).whenStable();
    expect(text(booking, '[role="alert"]')).toBe(
      'تاریخ و ساعت را انتخاب کنید، تعداد مهمان را بنویسید و یک شمارهٔ موبایل ایران وارد کنید.',
    );
    const settings = await render(HySettingsBlock);
    expect(labels(settings)).toEqual(
      expect.arrayContaining(['نام فضای کار', 'تیم‌ها', 'اسناد فضای کار']),
    );
    expect(settings.textContent).toContain('فرستادن یادآوری قرارها');
    const wallet = await render(HyWalletBlock, { accounts: [], loading: true, error: 'x' });
    expect(text(wallet, 'h2')).toBe('کیف پول');
    expect(text(wallet, '[role="status"]')).toBe('در حال بارگیری حساب‌ها');
    expect(text(wallet, 'button')).toBe('تلاش دوباره');
    expect(text(await render(HyWalletBlock, { accounts: [] }), 'section > p')).toBe(
      'هنوز حسابی وجود ندارد',
    );
    const stack = await render(HyWalletBlock, {
      accounts: [{ id: 'a', label: 'A', balance: 1, currency: 'USD' }],
    });
    expect(
      stack.querySelector('hy-card-stack [aria-label="حساب‌ها"], [aria-label="حساب‌ها"]'),
    ).not.toBeNull();
    const transfer = await render(HyTransferBlock, { state: 'success' });
    expect(text(transfer, 'label.recipient')).toBe('گیرنده');
    expect(
      transfer.querySelector('hy-numeric-keypad [aria-label^="مبلغ"], [aria-label^="مبلغ"]'),
    ).not.toBeNull();
    expect(text(transfer, '[role="status"]')).toBe('انتقال انجام شد');
  });

  it('shows localized validation messages and lets labels and a block locale win', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ locale: 'fa' })] });
    const auth = await render(HyAuthBlock);
    auth.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await TestBed.inject(ApplicationRef).whenStable();
    expect(auth.textContent).toContain('یک مقدار وارد کنید.');
    expect(auth.textContent).not.toContain('required');
    const booking = await render(HyBookingBlock, { labels: { request: 'رزرو کن' } });
    expect(text(booking, 'button[type="submit"]')).toBe('رزرو کن');
    const settings = await render(HySettingsBlock, { labels: { save: 'ثبت' } });
    expect(text(settings, 'button[type="submit"]')).toBe('ثبت');
  });

  it('lets a block locale win over an English Hyalo locale', async () => {
    const auth = await render(HyAuthBlock, { locale: 'fa' });
    expect(text(auth, 'h2')).toBe('خوش آمدید');
    auth.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await TestBed.inject(ApplicationRef).whenStable();
    expect(auth.textContent).toContain('یک مقدار وارد کنید.');
    const english = await render(HyAuthBlock);
    english.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await TestBed.inject(ApplicationRef).whenStable();
    expect(english.textContent).toContain('Enter a value.');
  });

  it('passes the booking locale to its guests stepper', async () => {
    const booking = await render(HyBookingBlock, { locale: 'fa' });
    expect(
      [...booking.querySelectorAll('hy-number-input button')].map((button) =>
        button.getAttribute('aria-label'),
      ),
    ).toEqual(['کاهش مقدار', 'افزایش مقدار']);
    expect(booking.querySelector<HTMLInputElement>('hy-number-input input')?.value).toBe('۱');
    const english = await render(HyBookingBlock);
    expect(english.querySelector<HTMLInputElement>('hy-number-input input')?.value).toBe('1');
    expect(
      [...english.querySelectorAll('hy-number-input button')].map((button) =>
        button.getAttribute('aria-label'),
      ),
    ).toEqual(['Decrease value', 'Increase value']);
  });
});
