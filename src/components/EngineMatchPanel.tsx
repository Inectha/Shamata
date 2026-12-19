import React from 'react';
import { PlaySparPanel } from './PlaySparPanel';

type PlaySparPanelProps = React.ComponentProps<typeof PlaySparPanel>;

/**
 * Dedicated Engine-vs-Engine Match Arena Dockview panel,
 * separated from human Sparring & Blunder Coach.
 */
export const EngineMatchPanel: React.FC<Omit<PlaySparPanelProps, 'mode'>> = (props) => {
  return <PlaySparPanel {...props} mode="match" />;
};
