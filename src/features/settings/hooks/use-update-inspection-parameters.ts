"use client";

import { useMutation } from "@tanstack/react-query";
import { updateInspectionParameters } from "@/features/settings/api/settings-api";
import type { InspectionParameter } from "@/features/qc/constants";
import type { UpdateInspectionParametersParsed } from "@/schemas/settings";

export function useUpdateInspectionParameters() {
  return useMutation<InspectionParameter[], Error, UpdateInspectionParametersParsed>({
    mutationFn: updateInspectionParameters,
  });
}
