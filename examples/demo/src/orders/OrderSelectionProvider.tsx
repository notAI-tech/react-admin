import * as React from 'react';
import { useMemo } from 'react';
import {
    HandleSelectAllParams,
    ListContextProvider,
    useListContext,
    useRecordSelection,
    useSelectAll,
} from 'react-admin';

import { Order } from '../types';

/**
 * By default, the selection is persisted and shared by all the tabs of the
 * order list, so it may contain orders that don't have the current status.
 * Use a local selection instead, to be reset with a key for each status.
 */
const OrderSelectionProvider = ({
    children,
}: {
    children: React.ReactNode;
}) => {
    const listContext = useListContext();
    const { filterValues, isPlaceholderData, resource, sort } = listContext;
    const [selectedIds, { select, toggle, clearSelection }] =
        useRecordSelection<Order>({ disableSyncWithStore: true });
    const selectAll = useSelectAll({
        resource,
        sort,
        filter: filterValues,
        disableSyncWithStore: true,
    });
    const value = useMemo(
        () => ({
            ...listContext,
            selectedIds,
            // The placeholder rows may come from another tab
            onSelect: isPlaceholderData ? ignore : select,
            onToggleItem: isPlaceholderData ? ignore : toggle,
            onSelectAll: ({
                limit,
                queryOptions,
            }: HandleSelectAllParams<Order> = {}) =>
                selectAll({
                    limit,
                    queryOptions: {
                        ...queryOptions,
                        onSuccess: result => {
                            select(result.data.map(({ id }) => id));
                            queryOptions?.onSuccess?.(result);
                        },
                    },
                }),
            onUnselectItems: () => clearSelection(),
        }),
        [
            clearSelection,
            isPlaceholderData,
            listContext,
            select,
            selectAll,
            selectedIds,
            toggle,
        ]
    );
    return (
        <ListContextProvider value={value as typeof listContext}>
            {children}
        </ListContextProvider>
    );
};

const ignore = () => {};

export default OrderSelectionProvider;
