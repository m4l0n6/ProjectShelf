import type { ReactNode } from 'react';
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import type { Project } from '@/lib/schema';

export function SortableProjects({
  projects,
  onMove,
  children,
}: {
  projects: Project[];
  onMove: (id: string, overId: string) => void;
  children: ReactNode;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const nameOf = (id: string | number) => projects.find((p) => p.id === id)?.name ?? '';
  const place = (id: string | number) =>
    `position ${projects.findIndex((p) => p.id === id) + 1} of ${projects.length}`;
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${nameOf(active.id)}, ${place(active.id)}.`,
    onDragOver: ({ active, over }) => over && `${nameOf(active.id)} is now at ${place(over.id)}.`,
    onDragEnd: ({ active, over }) => over && `Dropped ${nameOf(active.id)} at ${place(over.id)}.`,
    onDragCancel: ({ active }) => `Canceled. ${nameOf(active.id)} returned to its original position.`,
  } as Announcements;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable: 'Press Space to pick up a project, use the arrow keys to move it, press Space again to drop it, or Esc to cancel.',
        },
      }}
      onDragEnd={({ active, over }) => {
        if (over && over.id !== active.id) onMove(String(active.id), String(over.id));
      }}
    >
      <SortableContext items={projects} strategy={verticalListSortingStrategy}>
        {children}
      </SortableContext>
    </DndContext>
  );
}
