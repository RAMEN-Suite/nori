import { type Routes } from '@angular/router';

import { PARAMETERS } from './app-route-parameters';
import { hasWorkspace } from './guards/workspace.guard';
import { RelationViewComponent } from './view/components/workspace/inspector/relation-view/relation-view.component';
import { NodeViewComponent } from './view/components/workspace/inspector/node-view/node-view.component';
import { InspectorEmptyComponent } from './view/components/workspace/inspector/empty/inspector-empty.component';
import type * as WorkspaceScreenModule from './view/screens/workspace/workspace.screen';
import type * as ProjectEntryScreenModule from './view/screens/project-entry/project-entry.screen';
import type * as HomeScreenModule from './view/screens/home/home.screen';

export const routes: Routes = [
  {
    path: '',
    loadComponent: (): Promise<typeof HomeScreenModule.HomeScreen> =>
      import('./view/screens/home/home.screen').then(
        (module: typeof HomeScreenModule): typeof HomeScreenModule.HomeScreen => module.HomeScreen,
      ),
  },
  {
    path: 'start',
    loadComponent: (): Promise<typeof ProjectEntryScreenModule.ProjectEntryScreen> =>
      import('./view/screens/project-entry/project-entry.screen').then(
        (module: typeof ProjectEntryScreenModule): typeof ProjectEntryScreenModule.ProjectEntryScreen =>
          module.ProjectEntryScreen,
      ),
  },
  {
    path: 'open',
    loadComponent: (): Promise<typeof ProjectEntryScreenModule.ProjectEntryScreen> =>
      import('./view/screens/project-entry/project-entry.screen').then(
        (module: typeof ProjectEntryScreenModule): typeof ProjectEntryScreenModule.ProjectEntryScreen =>
          module.ProjectEntryScreen,
      ),
  },
  {
    path: `ws/:${PARAMETERS.PROJECT}`,
    canActivate: [hasWorkspace],
    loadComponent: (): Promise<typeof WorkspaceScreenModule.WorkspaceScreen> =>
      import('./view/screens/workspace/workspace.screen').then(
        (module: typeof WorkspaceScreenModule): typeof WorkspaceScreenModule.WorkspaceScreen => module.WorkspaceScreen,
      ),
    children: [
      {
        path: '',
        component: InspectorEmptyComponent,
      },
      {
        path: `:${PARAMETERS.LEVEL}`,
        component: InspectorEmptyComponent,
      },
      {
        path: `:${PARAMETERS.LEVEL}/relation/:${PARAMETERS.RELATION}`,
        component: RelationViewComponent,
      },
      {
        path: `:${PARAMETERS.LEVEL}/:${PARAMETERS.NODE}`,
        component: NodeViewComponent,
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
