import * as React from 'react';
import { Fragment, useCallback, useEffect } from 'react';
import {
    AutocompleteInput,
    BooleanField,
    BulkDeleteButton,
    BulkUpdateButton,
    Count,
    DataTable,
    DateField,
    DateInput,
    ExportButton,
    FilterButton,
    List,
    NullableBooleanInput,
    NumberInput,
    ReferenceField,
    ReferenceInput,
    SearchInput,
    ColumnsButton,
    TopToolbar,
    useDefaultTitle,
    useListContext,
    useStore,
} from 'react-admin';
import { useMediaQuery, Divider, Tabs, Tab, Theme } from '@mui/material';
import AssignmentReturnIcon from '@mui/icons-material/AssignmentReturn';

import CustomerReferenceField from '../visitors/CustomerReferenceField';
import AddressField from '../visitors/AddressField';
import MobileGrid from './MobileGrid';
import { Customer, Order } from '../types';

const storeKeyByStatus = {
    ordered: 'orders.list1',
    delivered: 'orders.list2',
    cancelled: 'orders.list3',
};

const ListActions = () => {
    const { filterValues } = useListContext();
    const status =
        (filterValues.status as 'ordered' | 'delivered' | 'cancelled') ??
        'ordered';
    return (
        <TopToolbar>
            <FilterButton />
            <ColumnsButton storeKey={storeKeyByStatus[status]} />
            <ExportButton />
        </TopToolbar>
    );
};

const OrdersTitle = () => {
    const title = useDefaultTitle();
    const { defaultTitle } = useListContext();
    return (
        <>
            <title>{`${title} - ${defaultTitle}`}</title>
            <span>{defaultTitle}</span>
        </>
    );
};

const OrderList = () => (
    <List
        filterDefaultValues={{ status: 'ordered' }}
        sort={{ field: 'date', order: 'DESC' }}
        perPage={25}
        filters={orderFilters}
        actions={<ListActions />}
        title={<OrdersTitle />}
        queryOptions={{ meta: { embed: 'customer' } }}
    >
        <TabbedDatagrid />
    </List>
);

const orderFilters = [
    <SearchInput source="q" alwaysOn />,
    <ReferenceInput source="customer_id" reference="customers">
        <AutocompleteInput
            optionText={(choice?: Customer) =>
                choice?.id // the empty choice is { id: '' }
                    ? `${choice.first_name} ${choice.last_name}`
                    : ''
            }
            sx={{ minWidth: 200 }}
        />
    </ReferenceInput>,
    <DateInput source="date_gte" parse={d => new Date(d).toISOString()} />,
    <DateInput source="date_lte" parse={d => new Date(d).toISOString()} />,
    <NumberInput source="total_gte" />,
    <NullableBooleanInput source="returned" />,
];

const tabs = [
    { id: 'ordered', name: 'ordered' },
    { id: 'delivered', name: 'delivered' },
    { id: 'cancelled', name: 'cancelled' },
];

const currencyStyle = {
    style: 'currency' as const,
    currency: 'USD',
};

const DeliveredBulkActionButtons = () => (
    <>
        <BulkUpdateButton
            label="resources.orders.action.mark_as_returned"
            icon={<AssignmentReturnIcon />}
            data={{ returned: true }}
            successMessage="resources.orders.notifications.marked_as_returned"
        />
        <BulkDeleteButton />
    </>
);

// The selection is shared by all the tabs, and persisted when leaving the list.
// Clear it when the status changes, so that bulk actions never apply to orders from another tab.
const useClearSelectionOnStatusChange = () => {
    const { filterValues, onUnselectItems } = useListContext();
    const status = filterValues.status ?? 'ordered';
    const [selectionStatus, setSelectionStatus] = useStore<string>(
        'orders.selectionStatus'
    );

    useEffect(() => {
        if (selectionStatus !== status) {
            onUnselectItems();
            setSelectionStatus(status);
        }
    }, [onUnselectItems, selectionStatus, setSelectionStatus, status]);
};

const TabbedDatagrid = () => {
    useClearSelectionOnStatusChange();
    const listContext = useListContext();
    const { filterValues, setFilters, displayedFilters } = listContext;
    const isXSmall = useMediaQuery<Theme>(theme =>
        theme.breakpoints.down('sm')
    );

    const handleChange = useCallback(
        (event: React.ChangeEvent<{}>, value: any) => {
            setFilters &&
                setFilters(
                    { ...filterValues, status: value },
                    displayedFilters
                );
        },
        [displayedFilters, filterValues, setFilters]
    );

    return (
        <Fragment>
            <Tabs
                variant="fullWidth"
                centered
                value={filterValues.status ?? 'ordered'}
                indicatorColor="primary"
                onChange={handleChange}
            >
                {tabs.map(choice => (
                    <Tab
                        key={choice.id}
                        label={
                            <span>
                                {choice.name} (
                                <Count
                                    filter={{
                                        ...filterValues,
                                        status: choice.name,
                                    }}
                                    sx={{ lineHeight: 'inherit' }}
                                />
                                )
                            </span>
                        }
                        value={choice.id}
                    />
                ))}
            </Tabs>
            <Divider />
            {isXSmall ? (
                <MobileGrid />
            ) : (
                <>
                    {(filterValues.status == null ||
                        filterValues.status === 'ordered') && (
                        <OrdersTable storeKey={storeKeyByStatus.ordered} />
                    )}
                    {filterValues.status === 'delivered' && (
                        <OrdersTable
                            storeKey={storeKeyByStatus.delivered}
                            bulkActionButtons={deliveredBulkActionButtons}
                            isRowSelectable={isDelivered}
                        >
                            <Column
                                field={BooleanField}
                                source="returned"
                                align="right"
                                sx={{ mt: -0.5, mb: -0.5 }}
                            />
                        </OrdersTable>
                    )}
                    {filterValues.status === 'cancelled' && (
                        <OrdersTable storeKey={storeKeyByStatus.cancelled} />
                    )}
                </>
            )}
        </Fragment>
    );
};

// The previous tab's orders stay displayed while the delivered orders are loading
// DataTable passes undefined for selected orders from another page: keep them selected
const isDelivered = (order?: Order) => !order || order.status === 'delivered';
const deliveredBulkActionButtons = <DeliveredBulkActionButtons />;

const Column = DataTable.Col<Order>;
const ColumnNumber = DataTable.NumberCol<Order>;

const OrdersTable = React.memo(
    ({
        storeKey,
        bulkActionButtons,
        isRowSelectable,
        children,
    }: {
        storeKey: string;
        bulkActionButtons?: React.ReactNode;
        isRowSelectable?: (order?: Order) => boolean;
        children?: React.ReactNode;
    }) => (
        <DataTable<Order>
            rowClick="edit"
            hiddenColumns={['total_ex_taxes', 'delivery_fees', 'taxes']}
            storeKey={storeKey}
            bulkActionButtons={bulkActionButtons}
            isRowSelectable={isRowSelectable}
        >
            <Column source="date">
                <DateField source="date" showTime />
            </Column>
            <Column source="reference" />
            {/* FIXME: Sort by reference field does not work with ra-data-graphql */}
            <Column
                source="customer.last_name"
                label="resources.orders.fields.customer_id"
            >
                <CustomerReferenceField />
            </Column>
            <Column label="resources.orders.fields.address">
                <ReferenceField
                    source="customer_id"
                    reference="customers"
                    link={false}
                >
                    <AddressField />
                </ReferenceField>
            </Column>
            <ColumnNumber
                source="basket.length"
                label="resources.orders.fields.nb_items"
            />
            <ColumnNumber source="total_ex_taxes" options={currencyStyle} />
            <ColumnNumber source="delivery_fees" options={currencyStyle} />
            <ColumnNumber source="taxes" options={currencyStyle} />
            <ColumnNumber
                source="total"
                options={currencyStyle}
                sx={{ fontWeight: 'bold' }}
            />
            {children}
        </DataTable>
    )
);

export default OrderList;
