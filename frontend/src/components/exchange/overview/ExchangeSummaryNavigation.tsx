import React from 'react';
import { Clock, LucideIcon, ShoppingCart, Store, User } from 'lucide-react';
import type { OverviewSection } from '../../../utils/exchangeStateGuard';

interface ExchangeSummaryNavigationProps {
  activeSection: OverviewSection;
  historyCount: number;
  onSelectSection: (section: OverviewSection) => void;
}

/**
 * ExchangeSummaryNavigation — Glassmorphism segmented navigation bar
 * preserving all four sections and URL synchronization.
 */
export const ExchangeSummaryNavigation: React.FC<ExchangeSummaryNavigationProps> = ({
  activeSection,
  historyCount,
  onSelectSection,
}) => {
  const tabs: Array<{
    key: OverviewSection;
    label: string;
    Icon: LucideIcon;
  }> = [
    { key: 'summary', label: 'Account Summary', Icon: User },
    { key: 'buyer', label: 'Buyer Summary', Icon: ShoppingCart },
    { key: 'seller', label: 'Seller Summary', Icon: Store },
    { key: 'history', label: `Transaction History (${historyCount})`, Icon: Clock },
  ];

  return (
    <div className="exov-tabs-bar" role="tablist" aria-label="Exchange Summary Sections">
      {tabs.map(({ key, label, Icon }) => {
        const active = activeSection === key;
        return (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelectSection(key)}
            className={`exov-tab-btn${active ? ' is-active' : ''}`}
          >
            <Icon size={15} aria-hidden={true} />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
};
