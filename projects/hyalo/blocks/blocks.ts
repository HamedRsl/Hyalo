import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  type Signal,
} from '@angular/core';
import { HyLocale, pickLocaleMessages } from '@hyalo/angular/core';
import { HyButton } from '@hyalo/angular/button';
import { HyCard } from '@hyalo/angular/card';
import { HyNumberTicker } from '@hyalo/angular/number-ticker';
import { HyStat } from '@hyalo/angular/stat';
import { HyFilterBar, type HyFilterField, type HyFilterToken } from '@hyalo/angular/filter';

interface BlockMessages {
  readonly heroAction: string;
  readonly pricingHeading: string;
  readonly monthly: string;
  readonly annual: string;
  readonly billing: string;
  readonly choose: string;
  readonly featureHeading: string;
  readonly testimonialsHeading: string;
  readonly productAction: string;
  readonly dashboardContent: string;
  readonly activityHeading: string;
  readonly filter: string;
}

/** Default text of the content blocks, picked by locale. Every value can be replaced by its input. */
const BLOCK_MESSAGES = {
  en: {
    heroAction: 'Get started',
    pricingHeading: 'Plans for your next chapter',
    monthly: 'Monthly',
    annual: 'Annual',
    billing: 'Billing period',
    choose: 'Choose',
    featureHeading: 'Built for the way you work',
    testimonialsHeading: 'Trusted by thoughtful teams',
    productAction: 'View product',
    dashboardContent: 'Dashboard content',
    activityHeading: 'Recent activity',
    filter: 'Filter results',
  },
  fa: {
    heroAction: 'شروع کنید',
    pricingHeading: 'طرحی برای قدم بعدی شما',
    monthly: 'ماهانه',
    annual: 'سالانه',
    billing: 'دورهٔ پرداخت',
    choose: 'انتخاب',
    featureHeading: 'ساخته‌شده برای روش کار شما',
    testimonialsHeading: 'مورد اعتماد تیم‌های حرفه‌ای',
    productAction: 'مشاهدهٔ محصول',
    dashboardContent: 'محتوای داشبورد',
    activityHeading: 'فعالیت‌های اخیر',
    filter: 'فیلتر نتایج',
  },
} satisfies Record<string, BlockMessages>;

/** Gives a block its default text in the input locale, or else the Hyalo locale. */
function injectBlockText(locale: () => string | undefined): Signal<BlockMessages> {
  const globalLocale = inject(HyLocale);
  return computed(() => pickLocaleMessages(BLOCK_MESSAGES, locale() || globalLocale.locale()));
}

@Component({
  selector: 'hy-hero-block',
  imports: [HyButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hero-block.html',
  styleUrl: './hero-block.css',
})
export class HyHeroBlock {
  readonly eyebrow = input('');
  readonly heading = input.required<string>();
  readonly description = input('');
  readonly actionHref = input('');
  /** Defaults to the localized "Get started". */
  readonly actionLabel = input<string>();
  /** Defaults to the Hyalo locale. */
  readonly locale = input<string>();
  private readonly messages = injectBlockText(this.locale);
  protected readonly actionText = computed(() => this.actionLabel() ?? this.messages().heroAction);
}
export interface HyPricingPlan {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly monthly: number;
  readonly annual: number;
  readonly features: readonly string[];
  readonly href: string;
  readonly featured?: boolean;
}
@Component({
  selector: 'hy-pricing-block',
  imports: [HyCard, HyButton, HyNumberTicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pricing-block.html',
  styleUrl: './pricing-block.css',
})
export class HyPricingBlock {
  /** Defaults to the localized "Plans for your next chapter". */
  readonly heading = input<string>();
  readonly plans = input.required<readonly HyPricingPlan[]>();
  readonly billing = model<'monthly' | 'annual'>('monthly');
  /** Formats prices and picks the default text. Defaults to the Hyalo locale. */
  readonly locale = input<string>();
  readonly currencyFormat = input<Intl.NumberFormatOptions>({
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  });
  /** Defaults to the localized "Monthly". */
  readonly monthlyLabel = input<string>();
  /** Defaults to the localized "Annual". */
  readonly annualLabel = input<string>();
  /** Accessible name of the billing switch. Defaults to the localized "Billing period". */
  readonly billingLabel = input<string>();
  /** Defaults to the localized "Choose". */
  readonly actionLabel = input<string>();
  private readonly messages = injectBlockText(this.locale);
  protected readonly text = computed(() => {
    const messages = this.messages();
    return {
      heading: this.heading() ?? messages.pricingHeading,
      monthly: this.monthlyLabel() ?? messages.monthly,
      annual: this.annualLabel() ?? messages.annual,
      billing: this.billingLabel() ?? messages.billing,
      action: this.actionLabel() ?? messages.choose,
    };
  });
}
export interface HyFeature {
  readonly id: string;
  readonly title: string;
  readonly description: string;
}
@Component({
  selector: 'hy-feature-block',
  imports: [HyCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './feature-block.html',
  styleUrl: './feature-block.css',
})
export class HyFeatureBlock {
  /** Defaults to the localized "Built for the way you work". */
  readonly heading = input<string>();
  readonly features = input.required<readonly HyFeature[]>();
  /** Defaults to the Hyalo locale. */
  readonly locale = input<string>();
  private readonly messages = injectBlockText(this.locale);
  protected readonly headingText = computed(() => this.heading() ?? this.messages().featureHeading);
}
export interface HyTestimonial {
  readonly id: string;
  readonly quote: string;
  readonly author: string;
  readonly role: string;
}
@Component({
  selector: 'hy-testimonials-block',
  imports: [HyCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './testimonials-block.html',
  styleUrl: './testimonials-block.css',
})
export class HyTestimonialsBlock {
  /** Defaults to the localized "Trusted by thoughtful teams". */
  readonly heading = input<string>();
  readonly items = input.required<readonly HyTestimonial[]>();
  /** Defaults to the Hyalo locale. */
  readonly locale = input<string>();
  private readonly messages = injectBlockText(this.locale);
  protected readonly headingText = computed(
    () => this.heading() ?? this.messages().testimonialsHeading,
  );
}
@Component({
  selector: 'hy-product-block',
  imports: [HyButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './product-block.html',
  styleUrl: './product-block.css',
})
export class HyProductBlock {
  readonly category = input('');
  readonly heading = input.required<string>();
  readonly description = input('');
  readonly price = input.required<string>();
  readonly actionHref = input.required<string>();
  /** Defaults to the localized "View product". */
  readonly actionLabel = input<string>();
  /** Defaults to the Hyalo locale. */
  readonly locale = input<string>();
  private readonly messages = injectBlockText(this.locale);
  protected readonly actionText = computed(
    () => this.actionLabel() ?? this.messages().productAction,
  );
}
@Component({
  selector: 'hy-dashboard-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dashboard-block.html',
  styleUrl: './dashboard-block.css',
})
export class HyDashboardBlock {
  readonly maxHeight = input<string>();
  /** Accessible name of the scrolling content. Defaults to the localized "Dashboard content". */
  readonly contentLabel = input<string>();
  /** Defaults to the Hyalo locale. */
  readonly locale = input<string>();
  private readonly messages = injectBlockText(this.locale);
  protected readonly contentName = computed(
    () => this.contentLabel() ?? this.messages().dashboardContent,
  );
}
export interface HyKpi {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly trend?: string;
  readonly prefix?: string;
  readonly suffix?: string;
}
@Component({
  selector: 'hy-kpi-strip-block',
  imports: [HyStat],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kpi-strip-block.html',
  styleUrl: './kpi-strip-block.css',
})
export class HyKpiStripBlock {
  readonly items = input.required<readonly HyKpi[]>();
  readonly locale = input<string>();
}
export interface HyActivity {
  readonly id: string;
  readonly heading: string;
  readonly description: string;
  readonly time: string;
  readonly dateTime: string;
}
@Component({
  selector: 'hy-activity-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './activity-block.html',
  styleUrl: './activity-block.css',
})
export class HyActivityBlock {
  /** Defaults to the localized "Recent activity". */
  readonly heading = input<string>();
  readonly items = input.required<readonly HyActivity[]>();
  /** Defaults to the Hyalo locale. */
  readonly locale = input<string>();
  private readonly messages = injectBlockText(this.locale);
  protected readonly headingText = computed(
    () => this.heading() ?? this.messages().activityHeading,
  );
}
@Component({
  selector: 'hy-filter-toolbar-block',
  imports: [HyFilterBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './filter-toolbar-block.html',
})
export class HyFilterToolbarBlock<C extends HyFilterToken> {
  readonly fields = input.required<readonly HyFilterField<C>[]>();
  readonly clauses = model<readonly C[]>([]);
  /** Defaults to the localized "Filter results". */
  readonly label = input<string>();
  /** Defaults to the Hyalo locale. */
  readonly locale = input<string>();
  private readonly messages = injectBlockText(this.locale);
  protected readonly labelText = computed(() => this.label() ?? this.messages().filter);
}
