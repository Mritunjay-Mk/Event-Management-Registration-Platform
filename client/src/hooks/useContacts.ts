import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "react-toastify";
import type {
  AddContactNoteInput,
  ApiResponse,
  ContactDetailResponse,
  ContactDto,
  ContactsListResponse,
  CreateContactInput,
  UpdateContactInput,
} from "@ems/shared";
import { api, getErrorMessage } from "@/lib/api";

export interface ContactFilters {
  page: number;
  limit: number;
  search?: string;
  status?: string;
  tag?: string;
}

export function useContacts(filters: ContactFilters) {
  return useQuery({
    queryKey: ["contacts", filters],
    queryFn: async (): Promise<ContactsListResponse> => {
      const params: Record<string, string | number> = {
        page: filters.page,
        limit: filters.limit,
      };
      if (filters.search?.trim()) params.search = filters.search.trim();
      if (filters.status && filters.status !== "all") {
        params.status = filters.status;
      }
      if (filters.tag?.trim()) params.tag = filters.tag.trim();

      const { data } = await api.get<ApiResponse<ContactsListResponse>>(
        "/contacts",
        { params }
      );
      if (!data.success || !data.data) {
        throw new Error(data.error || "Failed to load contacts");
      }
      return data.data;
    },
    placeholderData: keepPreviousData,
    staleTime: 20 * 1000,
  });
}

export function useContactDetail(contactId?: string) {
  return useQuery({
    queryKey: ["contact", contactId],
    queryFn: async (): Promise<ContactDetailResponse> => {
      const { data } = await api.get<ApiResponse<ContactDetailResponse>>(
        `/contacts/${contactId}`
      );
      if (!data.success || !data.data) {
        throw new Error(data.error || "Failed to load contact profile");
      }
      return data.data;
    },
    enabled: Boolean(contactId),
    staleTime: 15 * 1000,
  });
}

export function useCreateContact() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (values: CreateContactInput): Promise<ContactDto> => {
      const { data } = await api.post<ApiResponse<{ contact: ContactDto }>>(
        "/contacts",
        values
      );
      if (!data.success || !data.data?.contact) {
        throw new Error(data.error || "Failed to create contact");
      }
      return data.data.contact;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["contacts"] });
      toast.success("Contact added to CRM");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not add contact"));
    },
  });
}

export function useUpdateContact() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      values,
    }: {
      id: string;
      values: UpdateContactInput;
    }): Promise<ContactDto> => {
      const { data } = await api.patch<ApiResponse<{ contact: ContactDto }>>(
        `/contacts/${id}`,
        values
      );
      if (!data.success || !data.data?.contact) {
        throw new Error(data.error || "Failed to update contact");
      }
      return data.data.contact;
    },
    onSuccess: (contact) => {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ["contacts"] }),
        queryClient.invalidateQueries({ queryKey: ["contact", contact.id] }),
      ]);
      toast.success("Contact updated");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not update contact"));
    },
  });
}

export function useDeleteContact() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { data } = await api.delete<ApiResponse<{ message: string }>>(
        `/contacts/${id}`
      );
      if (!data.success) {
        throw new Error(data.error || "Failed to delete contact");
      }
    },
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: ["contact", id] });
      void queryClient.invalidateQueries({ queryKey: ["contacts"] });
      toast.success("Contact removed from CRM");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not delete contact"));
    },
  });
}

export function useAddContactNote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      contactId,
      values,
    }: {
      contactId: string;
      values: AddContactNoteInput;
    }): Promise<ContactDto> => {
      const { data } = await api.post<ApiResponse<{ contact: ContactDto }>>(
        `/contacts/${contactId}/notes`,
        values
      );
      if (!data.success || !data.data?.contact) {
        throw new Error(data.error || "Failed to add note");
      }
      return data.data.contact;
    },
    onSuccess: (contact) => {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ["contacts"] }),
        queryClient.invalidateQueries({ queryKey: ["contact", contact.id] }),
      ]);
      toast.success("Note added");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not add note"));
    },
  });
}

export function useDeleteContactNote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      contactId,
      noteId,
    }: {
      contactId: string;
      noteId: string;
    }): Promise<ContactDto> => {
      const { data } = await api.delete<ApiResponse<{ contact: ContactDto }>>(
        `/contacts/${contactId}/notes/${noteId}`
      );
      if (!data.success || !data.data?.contact) {
        throw new Error(data.error || "Failed to remove note");
      }
      return data.data.contact;
    },
    onSuccess: (contact) => {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ["contacts"] }),
        queryClient.invalidateQueries({ queryKey: ["contact", contact.id] }),
      ]);
      toast.success("Note deleted");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not delete note"));
    },
  });
}

export function useExportContactsCsv() {
  return useMutation({
    mutationFn: async (filters: {
      search?: string;
      status?: string;
      tag?: string;
    }): Promise<void> => {
      const params: Record<string, string> = {};
      if (filters.search?.trim()) params.search = filters.search.trim();
      if (filters.status && filters.status !== "all") {
        params.status = filters.status;
      }
      if (filters.tag?.trim()) params.tag = filters.tag.trim();

      const response = await api.get<Blob>("/contacts/export", {
        params,
        responseType: "blob",
      });

      const blob = new Blob([response.data], {
        type: "text/csv;charset=utf-8;",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "crm-contacts.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    },
    onSuccess: () => {
      toast.success("Contacts CSV downloaded");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not export contacts CSV"));
    },
  });
}
