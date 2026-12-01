import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LucideNetwork, LucidePencil, LucideFolderPlus, LucideFolderOpen } from '@lucide/angular';
import { Button } from '@sushi-kit/angular';
import { environment } from '../../../../../environments/environment';
import { type Electron } from '../../../../../types/electron';
import { WindowState } from '../../../../states/window.state';

/** Application title bar; shows window controls when running in the desktop app. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'nori-title-bar',
  imports: [TranslocoPipe, Button, LucideNetwork, LucidePencil, LucideFolderPlus, LucideFolderOpen],
  templateUrl: './title-bar.component.html',
  styleUrl: './title-bar.component.scss',
})
export class TitleBarComponent {
  protected readonly windowState: WindowState = inject(WindowState);

  protected readonly electron: Electron | undefined = window.electron;
  protected readonly hasControls: boolean = window.platform !== 'darwin';
  protected readonly version: string = environment.appVersion;
}
