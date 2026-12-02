'use client';

// "Dashboard Widgets" section of the dashboard editor. Host-agnostic: the host owns the config
// and passes a functional onChange (see use-widgets-editor.ts). Two tabs: the widget list (what
// each widget shows) and the grid Layout (where it sits on grid dashboards), the latter loaded
// lazily so react-grid-layout only ships when opened.
import dynamic from 'next/dynamic';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LayoutDashboard, LayoutGrid, List, Plus } from 'lucide-react';
import { useWidgetsEditor } from './use-widgets-editor';
import { WidgetCard } from './widget-card';
import { WidgetListSortable } from './widget-list-sortable';
import type { AdminWidgetsConfig, BoardWithColumns, WidgetsConfigUpdater } from './widget-shared';

import { Loader } from '@/components/ui/loader';
const WidgetLayoutEditor = dynamic(() => import('./widget-layout-editor'), {
  ssr: false,
  loading: () => (
    <div className="h-32 flex items-center justify-center text-xs text-gray-400">
      <Loader className="h-4 w-4 mr-2" /> Loading layout editor…
    </div>
  ),
});

export function WidgetsConfigSection({
  value,
  onChange,
  boards,
  allBoards,
  noBoardsMessage = 'Select boards first to configure widgets.',
}: {
  value: AdminWidgetsConfig;
  onChange: (updater: WidgetsConfigUpdater) => void;
  /** Boards selected on this dashboard (with their visible columns). */
  boards: BoardWithColumns[];
  /** Every board loaded for the client — used to resolve what a mirror column mirrors. */
  allBoards?: BoardWithColumns[];
  noBoardsMessage?: string;
}) {
  const editor = useWidgetsEditor(onChange, boards);

  const addButton = (
    <Button
      variant="outline"
      size="sm"
      className="w-full border-dashed border-indigo-300 text-indigo-700 hover:bg-indigo-50"
      onClick={editor.addWidget}
      disabled={boards.length === 0}
    >
      <Plus className="h-4 w-4 mr-2" />
      Add Widget
    </Button>
  );

  return (
    <Card>
      <CardHeader
        className="cursor-pointer hover:bg-gray-50 transition-colors"
        onClick={() => editor.setEnabled(!value.enabled)}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <LayoutDashboard className="h-5 w-5 text-indigo-600" />
            <div>
              <CardTitle className="text-base">Dashboard Widgets</CardTitle>
              <CardDescription className="text-xs">
                Configure metric cards, lists and charts shown on the dashboard home page
              </CardDescription>
            </div>
          </div>
          <Switch
            checked={value.enabled}
            onCheckedChange={(checked) => editor.setEnabled(checked)}
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      </CardHeader>

      {value.enabled && (
        <CardContent className="space-y-4 pt-0">
          {value.widgets.length === 0 ? (
            <>
              <p className="text-sm text-gray-500 text-center py-4">
                No widgets configured yet. Add your first widget below.
              </p>
              {addButton}
            </>
          ) : (
            <Tabs defaultValue="widgets" className="w-full">
              <TabsList className="h-8">
                <TabsTrigger value="widgets" className="text-xs h-7"><List className="h-3.5 w-3.5 mr-1" /> Widgets</TabsTrigger>
                <TabsTrigger value="layout" className="text-xs h-7"><LayoutGrid className="h-3.5 w-3.5 mr-1" /> Layout</TabsTrigger>
              </TabsList>
              <TabsContent value="widgets" className="space-y-4 mt-3">
                <p className="text-[11px] text-gray-400">
                  Drag the grip to reorder widgets or move them between position slots; the arrows work too.
                  Slot dashboards (Provider, Internal, Medical, Attorney) render each slot where it is placed on the page;
                  grid dashboards (Company Admin, Non-Provider) ignore slots and use the Layout tab (or this order when no layout is saved).
                </p>
                <WidgetListSortable
                  widgets={value.widgets}
                  onReorder={editor.reorderWidgets}
                  renderCard={(widget, handle, index) => (
                    <WidgetCard
                      key={widget.id}
                      widget={widget}
                      index={index}
                      total={value.widgets.length}
                      boards={boards}
                      allBoards={allBoards}
                      dragHandleProps={handle}
                      onUpdate={(fields) => editor.updateWidget(widget.id, fields)}
                      onChangeBoard={(slug) => editor.changeBoard(widget.id, slug)}
                      onChangeType={(type) => editor.changeType(widget.id, type)}
                      onRemove={() => editor.removeWidget(widget.id)}
                      onMove={(dir) => editor.moveWidget(widget.id, dir)}
                    />
                  )}
                />
                {addButton}
              </TabsContent>
              <TabsContent value="layout" className="mt-3">
                <WidgetLayoutEditor
                  widgets={value.widgets}
                  boards={boards}
                  onApply={editor.applyLayout}
                  onReset={editor.resetLayout}
                />
              </TabsContent>
            </Tabs>
          )}

          {boards.length === 0 && (
            <p className="text-xs text-amber-600 text-center">{noBoardsMessage}</p>
          )}
        </CardContent>
      )}
    </Card>
  );
}
