import React, { useEffect, useRef } from 'react';
import { mountCohorts } from '../cohorts/manager.mjs';
import '../cohorts/cohorts.css';

// The same controller is exercised independently from the existing exam application.
export const CohortsView: React.FC = () => {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (root.current) return mountCohorts(root.current);
  }, []);
  return <div ref={root} />;
};
