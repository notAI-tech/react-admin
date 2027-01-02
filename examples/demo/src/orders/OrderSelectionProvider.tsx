import * as React from 'react';
import { useCallback, useMemo } from 'react';
import {
    ListContextProvider,
    useListContext,
    useRecordSelection,
    useSelectAll,
} from 'react-admin';

import { Order } from '../types';

/**
 * By default, the selection is shared by all the tabs of the order list.
 * Storing one selection per status prevents bulk actions from updating
 * orders selected in another tab.
 */
const OrderSelectionProvider = ({
    status,
    children,
}: {
    status: string;
    children: React.ReactNode;
}) => {
    const listContext = useListContext();
    const { filterValues, resource, sort } = listContext;
    const storeKey = `orders.${status}`;
    const [selectedIds, { select, toggle, unselect }] =
        useRecordSelection<Order>({ resource, storeKey });
    const onSelectAll = useSelectAll({
        resource,
        sort,
        filter: filterValues,
        storeKey,
    });
    const onUnselectItems = useCallback(
        (fromAllStoreKeys?: boolean) => unselect(selectedIds, fromAllStoreKeys),
        [selectedIds, unselect]
    );
    const value = useMemo(
        () => ({
            ...listContext,
            selectedIds,
            onSelect: select,
            onSelectAll: onSelectAll as typeof listContext.onSelectAll,
            onToggleItem: toggle,
            onUnselectItems,
        }),
        [listContext, onSelectAll, onUnselectItems, select, selectedIds, toggle]
    );
    return <ListContextProvider value={value}>{children}</ListContextProvider>;
};

export default OrderSelectionProvider;
