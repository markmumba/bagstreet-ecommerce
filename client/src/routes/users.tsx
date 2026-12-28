import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useState, useEffect } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from '@tanstack/react-table';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PhoneEmpty, PhoneFilterChoices, PhoneFilters, PhoneHeader, PhoneHeaderButton, PhoneList, PhoneListLoading, PhonePager, PhoneRow, PhoneRowMeta, PhoneSearch } from '@/components/layout/phone';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { UserDialog } from '@/components/users/UserDialog';
import { useUsers, useDeleteUser } from '@/hooks/useUsers';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { USER_ROLE } from 'shared';
import type { UserResponse } from 'shared';
import { Pencil, Plus, Trash2, Users } from 'lucide-react';
import { formatDate } from '@/lib/format';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { toast } from '@/lib/toast';
import { ErrorNotice, errorMessage } from '@/components/ui/notice';
import { useListParams } from '@/hooks/useListParams';

export const Route = createFileRoute('/users')({
  component: UsersPage,
});

const LIMIT = 20;


function UsersPage() {
  const { user: currentUser } = useAuth();
  const navigate = useNavigate();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserResponse | null>(null);
  const [sorting, setSorting] = useState<SortingState>([]);

  // Search, filters and page live in the URL.
  const list = useListParams({ role: '', status: '' });
  const { page, setPage, searchText: search, setSearchText: setSearch, query: debouncedSearch } = list;
  const roleFilter = String(list.params.role ?? '');
  const statusFilter = String(list.params.status ?? '');
  const setRoleFilter = (role: string) => list.update({ role });
  const setStatusFilter = (status: string) => list.update({ status });

  const { data: res, isLoading, isLoadingError, error: loadError } = useUsers({
    page,
    limit: LIMIT,
    search: debouncedSearch || undefined,
    role: roleFilter || undefined,
    status: statusFilter || undefined,
  });
  const error = isLoadingError ? loadError : null;

  const users: UserResponse[] = res?.items ?? [];
  const hasFilters = Boolean(debouncedSearch || roleFilter || statusFilter);

  const clearFilters = () => {
    setSearch('');
    list.update({ q: '', role: '', status: '' });
  };
  const total = res?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / LIMIT));

  const deleteMutation = useDeleteUser();

  useEffect(() => {
    if (currentUser && currentUser.role !== USER_ROLE.ADMIN) {
      navigate({ to: '/orders' });
    }
  }, [currentUser, navigate]);

  const handleCreate = () => { setEditingUser(null); setDialogOpen(true); };
  const userCount = `${total} user${total === 1 ? '' : 's'}`;
  const handleEdit = (u: UserResponse) => {
    setEditingUser(u);
    setDialogOpen(true);
  };

  const [deleteTarget, setDeleteTarget] = useState<UserResponse | null>(null);
  const handleDelete = (u: UserResponse) => {
    if (u.id === currentUser?.id) {
      toast.error("You can't delete your own account. Ask another admin to do it.");
      return;
    }
    setDeleteTarget(u);
  };

  const columns: ColumnDef<UserResponse>[] = [
    {
      accessorKey: 'full_name',
      header: 'Name',
      cell: ({ row }) => (
        <div>
          <p className="font-medium">{row.original.full_name}</p>
          <p className="text-xs text-muted-foreground">{row.original.email}</p>
        </div>
      ),
    },
    {
      accessorKey: 'role',
      header: 'Role',
      cell: ({ row }) => (
        <Badge variant={row.original.role === USER_ROLE.ADMIN ? 'default' : 'neutral'}>
          {row.original.role.toLowerCase()}
        </Badge>
      ),
    },
    {
      accessorKey: 'is_active',
      header: 'Status',
      cell: ({ row }) =>
        row.original.is_active ? (
          <Badge variant="success">active</Badge>
        ) : (
          <Badge variant="neutral">inactive</Badge>
        ),
    },
    {
      accessorKey: 'created_at',
      header: 'Created',
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">{formatDate(row.original.created_at)}</span>
      ),
    },
    {
      id: 'actions',
      header: () => <div className="text-right">Actions</div>,
      cell: ({ row }) => (
        <div className="flex justify-end gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => handleEdit(row.original)}
            aria-label={`Edit ${row.original.full_name || row.original.email}`}
          >
            Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => handleDelete(row.original)}
            disabled={deleteMutation.isPending}
            aria-label={`Delete ${row.original.full_name || row.original.email}`}
            className="hover:bg-destructive/10 hover:text-destructive"
          >
            Delete
          </Button>
        </div>
      ),
    },
  ];

  const table = useReactTable({
    data: users,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    onSortingChange: setSorting,
    state: { sorting },
  });

  return (
    <DashboardLayout>
      <PhoneHeader title="Users">
        <PhoneHeaderButton needsInternet label="New user" onClick={handleCreate}><Plus /></PhoneHeaderButton>
      </PhoneHeader>
      <div className="flex flex-col gap-3 p-4 md:hidden">
        <PhoneSearch value={search} onChange={setSearch} label="Search users by name or email" placeholder="Search name or email">
          <PhoneFilters active={Number(Boolean(roleFilter)) + Number(Boolean(statusFilter))} onClear={() => list.update({ role: '', status: '' })} resultLabel={isLoading ? undefined : userCount}>
            <PhoneFilterChoices label="Role" value={roleFilter} onChange={setRoleFilter} options={[
              { value: '', label: 'All' }, { value: USER_ROLE.ADMIN, label: 'Admin' }, { value: USER_ROLE.MANAGER, label: 'Manager' }, { value: USER_ROLE.CUSTOMER, label: 'Customer' },
            ]} />
            <PhoneFilterChoices label="Status" value={statusFilter} onChange={setStatusFilter} options={[
              { value: '', label: 'All' }, { value: 'true', label: 'Active' }, { value: 'false', label: 'Inactive' },
            ]} />
          </PhoneFilters>
        </PhoneSearch>
        {isLoading ? <PhoneListLoading /> : error ? (
          <ErrorNotice>{errorMessage(error, 'Users could not be loaded. Refresh the page to try again.')}</ErrorNotice>
        ) : users.length === 0 ? (
          <PhoneEmpty icon={Users} title={hasFilters ? 'No users match' : 'No users yet'} hint={hasFilters ? 'Try a different search, or clear the filters.' : 'Invite a staff member to manage the admin.'}>
            {hasFilters ? <Button variant="outline" onClick={clearFilters}>Clear filters</Button> : <Button onClick={handleCreate}>Invite user</Button>}
          </PhoneEmpty>
        ) : (
          <>
            <p className="text-[13px] text-muted-foreground">{userCount}</p>
            <PhoneList label="Users">
              {users.map((u) => (
                <PhoneRow key={u.id} title={u.full_name || u.email} onOpen={() => handleEdit(u)} menuLabel={u.full_name || u.email}
                  menu={
                    <>
                      <DropdownMenuItem onSelect={() => handleEdit(u)}><Pencil />Edit</DropdownMenuItem>
                      <DropdownMenuItem variant="destructive" disabled={deleteMutation.isPending} onSelect={() => handleDelete(u)}><Trash2 />Delete…</DropdownMenuItem>
                    </>
                  }>
                  <PhoneRowMeta><span className="truncate">{u.email}</span></PhoneRowMeta>
                  <span className="mt-1.5 flex gap-1.5">
                    <Badge variant={u.role === USER_ROLE.ADMIN ? 'default' : 'neutral'}>{u.role.toLowerCase()}</Badge>
                    {!u.is_active && <Badge variant="neutral">inactive</Badge>}
                  </span>
                </PhoneRow>
              ))}
            </PhoneList>
            <PhonePager page={page} totalPages={totalPages} onPageChange={setPage} />
          </>
        )}
      </div>

      <div className="flex flex-col gap-6 p-4 max-md:hidden sm:p-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold leading-tight">Users</h1>
            <p className="mt-1 text-sm text-muted-foreground">Manage staff accounts</p>
          </div>
        </div>

        {isLoading && (
          <div className="rounded-xl border bg-card p-6">
            <div className="space-y-3">
              <div className="skeleton h-8 w-32" />
              <div className="skeleton h-4 w-48" />
              <div className="skeleton h-28 w-full" />
            </div>
          </div>
        )}

        {error && (
          <ErrorNotice>{errorMessage(error, 'Users could not be loaded. Refresh the page to try again.')}</ErrorNotice>
        )}

        {!isLoading && !error && (
          <div className="space-y-4">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center gap-3">
              <Input
                type="search"
                aria-label="Search users by name or email"
                placeholder="Search name or email…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 w-full max-w-[240px]"
              />
              <Select value={roleFilter} onValueChange={(v) => setRoleFilter(v === 'all' ? '' : v)}>
                <SelectTrigger className="w-36" aria-label="Filter by role">
                  <SelectValue placeholder="All roles" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All roles</SelectItem>
                  <SelectItem value={USER_ROLE.ADMIN}>Admin</SelectItem>
                  <SelectItem value={USER_ROLE.MANAGER}>Manager</SelectItem>
                  <SelectItem value={USER_ROLE.CUSTOMER}>Customer</SelectItem>
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v === 'all' ? '' : v)}>
                <SelectTrigger className="w-36" aria-label="Filter by status">
                  <SelectValue placeholder="All statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="true">Active</SelectItem>
                  <SelectItem value="false">Inactive</SelectItem>
                </SelectContent>
              </Select>
              <div className="ml-auto text-sm text-muted-foreground">
                {total} user{total !== 1 ? 's' : ''}
              </div>
              <Button onClick={handleCreate}>
                <Plus className="h-4 w-4" />
                New user
              </Button>
            </div>

            <div className="overflow-hidden rounded-xl border bg-card">
              <Table>
                <TableHeader>
                  {table.getHeaderGroups().map((hg) => (
                    <TableRow key={hg.id}>
                      {hg.headers.map((h) => (
                        <TableHead key={h.id}>
                          {h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}
                        </TableHead>
                      ))}
                    </TableRow>
                  ))}
                </TableHeader>
                <TableBody>
                  {table.getRowModel().rows.length ? (
                    table.getRowModel().rows.map((row) => (
                      <TableRow key={row.id}>
                        {row.getVisibleCells().map((cell) => (
                          <TableCell key={cell.id}>
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={columns.length} className="h-[200px] text-center text-muted-foreground">
                        <div className="flex flex-col items-center gap-3">
                          <Users className="h-6 w-6" strokeWidth={1.5} />
                          {hasFilters ? (
                            <>
                              <div>
                                <p className="font-medium text-foreground">No users match these filters</p>
                                <p className="mt-1 text-sm text-muted-foreground">Try a different search, or clear the filters to see everyone.</p>
                              </div>
                              <Button variant="outline" onClick={clearFilters}>
                                Clear filters
                              </Button>
                            </>
                          ) : (
                            <>
                              <div>
                                <p className="font-medium text-foreground">No users yet</p>
                                <p className="mt-1 text-sm text-muted-foreground">Invite a staff member to manage the admin.</p>
                              </div>
                              <Button onClick={handleCreate}>
                                Invite user
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground tabular-nums">
                Page {page} of {totalPages} · {total} total
              </p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1}>
                  Previous
                </Button>
                <Button variant="outline" size="sm" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page >= totalPages}>
                  Next
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      <UserDialog open={dialogOpen} onOpenChange={setDialogOpen} user={editingUser} />
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete staff account?"
        description={<>{deleteTarget?.full_name} will lose access to the dashboard straight away. This can’t be undone.</>}
        confirmLabel="Delete"
        pendingLabel="Deleting…"
        destructive
        onConfirm={() => deleteMutation.mutateAsync(deleteTarget!.id)}
      />
    </DashboardLayout>
  );
}
