import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { getLevelEmblemTier } from './level-emblem.util';

let nextEmblemUid = 0;

/**
 * Evolving level emblem (Issue #18): shield + chevrons that grow into wings, gem and crown
 * as the player levels up. Scales to its host box, so size it from the parent.
 */
@Component({
  selector: 'app-level-emblem',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @let t = tier();
    <svg
      viewBox="0 0 64 64"
      class="h-full w-full"
      fill="none"
      role="img"
      [attr.aria-label]="'Level ' + level() + ' emblem'"
      [attr.data-tier]="t.tier"
      [style.filter]="'drop-shadow(0 0 4px ' + t.primary + '99)'"
    >
      <defs>
        <linearGradient
          [attr.id]="uid + '-rim'"
          x1="8"
          y1="6"
          x2="56"
          y2="58"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" [attr.stop-color]="t.secondary" />
          <stop offset="55%" [attr.stop-color]="t.primary" />
          <stop offset="100%" [attr.stop-color]="t.secondary" />
        </linearGradient>
        <linearGradient
          [attr.id]="uid + '-core'"
          x1="16"
          y1="12"
          x2="48"
          y2="54"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stop-color="#0B1220" />
          <stop offset="100%" stop-color="#191F32" />
        </linearGradient>
      </defs>

      @if (t.hasWings) {
        <polygon points="12,20 2,26 12,32 8,26" [attr.fill]="t.secondary" fill-opacity="0.9" />
        <polygon points="52,20 62,26 52,32 56,26" [attr.fill]="t.secondary" fill-opacity="0.9" />
        <polygon points="12,34 4,38 12,42" [attr.fill]="t.primary" fill-opacity="0.75" />
        <polygon points="52,34 60,38 52,42" [attr.fill]="t.primary" fill-opacity="0.75" />
      }

      <polygon
        points="32,5 52,14 55,34 43,52 32,59 21,52 9,34 12,14"
        [attr.fill]="'url(#' + uid + '-core)'"
        [attr.stroke]="'url(#' + uid + '-rim)'"
        stroke-width="2.5"
        stroke-linejoin="round"
      />

      @for (y of chevronYs(); track y) {
        <polyline
          [attr.points]="'22,' + y + ' 32,' + (y + 6) + ' 42,' + y"
          [attr.stroke]="t.primary"
          stroke-width="3"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      }

      @if (t.hasGem) {
        <polygon
          points="32,8 37,14 32,20 27,14"
          [attr.fill]="t.secondary"
          [attr.stroke]="t.primary"
          stroke-width="1"
        />
      }

      @if (t.hasCrown) {
        <polygon
          points="19,12 22,3 28,9 32,1 36,9 42,3 45,12"
          [attr.fill]="t.secondary"
          [attr.stroke]="t.primary"
          stroke-width="1"
          stroke-linejoin="round"
        />
      }
    </svg>
  `,
})
export class LevelEmblemComponent {
  readonly level = input<number>(1);

  protected readonly uid = `lem${nextEmblemUid++}`;
  protected readonly tier = computed(() => getLevelEmblemTier(this.level()));
  protected readonly chevronYs = computed(() =>
    Array.from({ length: this.tier().chevrons }, (_, i) => 24 + i * 6)
  );
}
