import React, { useId, useRef, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { AdminTab } from '../../../pages/AdminPage';
import {
  ADMIN_NAVIGATION_GROUPS,
  AdminNavGroupConfig,
  AdminNavGroupId,
  AdminNavItemConfig,
  findAdminNavigationMatch,
} from './adminNavigationConfig';

interface AdminNavigationItemProps {
  item: AdminNavItemConfig;
  isActive: boolean;
  isFocusable: boolean;
  onSelect: (tab: AdminTab) => void;
}

export const AdminNavigationItem: React.FC<AdminNavigationItemProps> = ({
  item,
  isActive,
  isFocusable,
  onSelect,
}) => {
  const Icon = item.icon;
  return (
    <button
      type="button"
      data-testid={`admin-nav-item-${item.key}`}
      tabIndex={isFocusable ? 0 : -1}
      aria-current={isActive ? 'page' : undefined}
      onClick={() => onSelect(item.key)}
      className={`owner-nav-item${isActive ? ' is-active' : ''}`}
    >
      <span className="owner-nav-item-main">
        <span className="owner-nav-item-icon" aria-hidden={true}>
          <Icon size={16} />
        </span>
        <span className="owner-nav-item-label">{item.label}</span>
      </span>
      <span className="owner-nav-item-trailing" aria-hidden={true}>
        {isActive && <span className="owner-nav-item-active-tag">Active</span>}
        <ChevronRight size={15} className="owner-nav-item-chevron" />
      </span>
    </button>
  );
};

interface AdminNavigationGroupProps {
  group: AdminNavGroupConfig;
  activeTab: AdminTab;
  isExpanded: boolean;
  hasActiveItem: boolean;
  triggerId: string;
  panelId: string;
  triggerRef: (el: HTMLButtonElement | null) => void;
  onToggle: (groupId: AdminNavGroupId) => void;
  onSelectItem: (tab: AdminTab, groupId: AdminNavGroupId) => void;
}

export const AdminNavigationGroup: React.FC<AdminNavigationGroupProps> = ({
  group,
  activeTab,
  isExpanded,
  hasActiveItem,
  triggerId,
  panelId,
  triggerRef,
  onToggle,
  onSelectItem,
}) => {
  const GroupIcon = group.icon;
  const moduleLabel = group.items.length === 1 ? '1 module' : `${group.items.length} modules`;

  return (
    <section
      className={`owner-nav-group${isExpanded ? ' is-expanded' : ''}${hasActiveItem ? ' has-active' : ''}`}
      data-testid={`admin-nav-group-${group.id}`}
    >
      <button
        ref={triggerRef}
        type="button"
        id={triggerId}
        data-testid={`admin-nav-trigger-${group.id}`}
        aria-expanded={isExpanded}
        aria-controls={panelId}
        onClick={() => onToggle(group.id)}
        className="owner-nav-group-trigger"
      >
        <div className="owner-nav-group-leading">
          <span className="owner-nav-group-icon" aria-hidden={true}>
            <GroupIcon size={18} />
          </span>
          <div className="owner-nav-group-text">
            <div className="owner-nav-group-title-row">
              <span className="owner-nav-group-code">{group.code}</span>
              <span className="owner-nav-group-title">{group.title}</span>
              {hasActiveItem && (
                <span className="owner-nav-group-active-pill">
                  <span className="owner-nav-active-dot" aria-hidden={true} />
                  <span>Current</span>
                </span>
              )}
            </div>
            <p className="owner-nav-group-desc">{group.description}</p>
          </div>
        </div>

        <div className="owner-nav-group-meta">
          <span className="owner-nav-group-count">{moduleLabel}</span>
          <span className={`owner-nav-group-chevron${isExpanded ? ' is-expanded' : ''}`} aria-hidden={true}>
            <ChevronDown size={18} />
          </span>
        </div>
      </button>

      <div
        id={panelId}
        role="region"
        aria-labelledby={triggerId}
        aria-hidden={!isExpanded}
        className={`owner-nav-group-panel${isExpanded ? ' is-expanded' : ''}`}
      >
        <div className="owner-nav-group-panel-inner">
          <div className="owner-nav-items-grid">
            {group.items.map((item) => (
              <AdminNavigationItem
                key={item.key}
                item={item}
                isActive={activeTab === item.key}
                isFocusable={isExpanded}
                onSelect={(tab) => onSelectItem(tab, group.id)}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

export interface AdminWorkspaceNavigationProps {
  activeTab: AdminTab;
  onSelectTab: (tab: AdminTab) => void;
}

export const AdminWorkspaceNavigation: React.FC<AdminWorkspaceNavigationProps> = ({
  activeTab,
  onSelectTab,
}) => {
  // All groups start collapsed on initial page load
  const [expandedGroupId, setExpandedGroupId] = useState<AdminNavGroupId | null>(null);
  const triggerRefs = useRef<Partial<Record<AdminNavGroupId, HTMLButtonElement | null>>>({});
  const baseId = useId();

  const { group: activeGroup, item: activeItem } = findAdminNavigationMatch(activeTab);
  const ActiveIcon = activeItem.icon;

  const handleToggleGroup = (groupId: AdminNavGroupId) => {
    setExpandedGroupId((prev) => (prev === groupId ? null : groupId));
  };

  const handleSelectItem = (tab: AdminTab, groupId: AdminNavGroupId) => {
    onSelectTab(tab);
    setExpandedGroupId(null);

    const triggerEl = triggerRefs.current[groupId];
    if (triggerEl && typeof triggerEl.focus === 'function') {
      if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(() => {
          triggerEl.focus({ preventScroll: true });
        });
      } else {
        triggerEl.focus({ preventScroll: true });
      }
    }
  };

  return (
    <nav aria-label="Admin Operations Workspaces" className="owner-nav-shell">
      <div className="owner-nav-accordion" data-testid="admin-nav-accordion">
        {ADMIN_NAVIGATION_GROUPS.map((group) => (
          <AdminNavigationGroup
            key={group.id}
            group={group}
            activeTab={activeTab}
            isExpanded={expandedGroupId === group.id}
            hasActiveItem={activeGroup.id === group.id}
            triggerId={`${baseId}-trigger-${group.id}`}
            panelId={`${baseId}-panel-${group.id}`}
            triggerRef={(el) => {
              triggerRefs.current[group.id] = el;
            }}
            onToggle={handleToggleGroup}
            onSelectItem={handleSelectItem}
          />
        ))}
      </div>

      <div
        className="owner-nav-current-bar"
        data-testid="admin-nav-current-workspace"
        aria-live="polite"
      >
        <span className="owner-nav-current-prefix">Current Workspace</span>
        <span className="owner-nav-current-sep" aria-hidden={true}>/</span>
        <span className="owner-nav-current-icon" aria-hidden={true}>
          <ActiveIcon size={15} />
        </span>
        <strong className="owner-nav-current-label">{activeItem.label}</strong>
        <span className="owner-nav-current-group-badge">{activeGroup.title}</span>
      </div>
    </nav>
  );
};
