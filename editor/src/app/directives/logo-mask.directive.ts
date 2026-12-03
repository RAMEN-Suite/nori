import { Directive } from '@angular/core';

/** Resolves the shared logo against the app base path in web and desktop builds. */
@Directive({ selector: '[noriLogoMask]', host: { '[style.mask-image]': "'url(images/nori-logo-clean.svg)'" } })
export class LogoMaskDirective {}
