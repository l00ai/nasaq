import type { DataSource, FieldCapabilities } from '@nasaq/core';
import { useEffect, useState } from 'react';

/** What the server allows for each field; null until known, or when it does not say. */
export function useFieldCapabilities<T>(
  source: DataSource<T>,
): Record<string, FieldCapabilities> | null {
  const [known, setKnown] = useState<{
    source: DataSource<T>;
    fields: Record<string, FieldCapabilities>;
  } | null>(null);
  useEffect(() => {
    let ignore = false;
    source.describe?.().then(
      (fields) => {
        if (!ignore) setKnown({ source, fields });
      },
      // Columns keep their own settings; the server still refuses what it cannot do.
      () => {},
    );
    return () => {
      ignore = true;
    };
  }, [source]);
  return known?.source === source ? known.fields : null;
}
