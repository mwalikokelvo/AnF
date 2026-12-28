import '../always-forever-sans.css';
import './kevo-float.css';
import '../workspace/form-ux.css';
import { installFormUx } from '../workspace/form-ux';

installFormUx();
import { createKevoFloat, type KevoStateEvent } from './float';
import { handlePillDrop } from './drop';
import { onDragDrop } from '../core/bridge';
import { mountDeskPill } from '../desk/pill';

export * from './float';
export * from './drop';

const root = document.getElementById('kevo-float-root');
if (root) {
  const floatView = createKevoFloat(root, {
    onResize: (expanded) => {
      try {
        import('@tauri-apps/api/core').then(({ invoke }) => {
          invoke('kevo_float_resize', { expanded }).catch(() => {});
        }).catch(() => {});
      } catch {
        // Not running inside Tauri
      }
    },
    onAnswerApproval: (id, approved) => {
      try {
        import('@tauri-apps/api/core').then(({ invoke }) => {
          invoke('kevo_hud_answer', { id: Number(id), approved }).catch(() => {});
        }).catch(() => {});
      } catch {
        // Not running inside Tauri
      }
    },
  });

  const deskRoot = document.createElement('div');
  root.appendChild(deskRoot);
  mountDeskPill(deskRoot);

  // Wire file drop through the HTML5 onDragDrop bridge
  void onDragDrop((payload) => {
    void handlePillDrop(payload, {
      showMessage: (msg) => floatView.showMessage(msg),
    });
  });

  // Listen for the Tauri state event and approval requests when running in Tauri
  try {
    import('@tauri-apps/api/event').then(({ listen }) => {
      listen<KevoStateEvent>('kevo://state', (e) => floatView.applyState(e.payload));
      listen<{ id: number; action: string; summary: string }>('kevo://approve', (e) => floatView.showApproval(e.payload));
    }).catch(() => {});
  } catch {
    // Not running inside Tauri (e.g. test environments)
  }
}
