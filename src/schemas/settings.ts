import { z } from "zod";
import { PARAMETER_KEYS } from "@/types/domain";

export const PARAMETER_LABEL_MIN = 2;
export const PARAMETER_LABEL_MAX = 80;

export const inspectionParameterInputSchema = z.object({
  key: z.enum(PARAMETER_KEYS, { error: "Unknown inspection parameter." }),
  label: z
    .string()
    .trim()
    .min(PARAMETER_LABEL_MIN, "Enter a label with at least 2 characters.")
    .max(PARAMETER_LABEL_MAX, "Use 80 characters or fewer."),
});

/**
 * The array order is the display order. All ten fixed keys must be present
 * exactly once, and labels must be unique (case-insensitive).
 */
export const updateInspectionParametersSchema = z
  .object({
    parameters: z
      .array(inspectionParameterInputSchema)
      .length(PARAMETER_KEYS.length, "Send all 10 inspection parameters."),
  })
  .superRefine((value, ctx) => {
    const seenKeys = new Set<string>();
    const seenLabels = new Map<string, number>();

    value.parameters.forEach((parameter, index) => {
      if (seenKeys.has(parameter.key)) {
        ctx.addIssue({
          code: "custom",
          path: ["parameters", index, "key"],
          message: "Each inspection parameter can appear only once.",
        });
      }
      seenKeys.add(parameter.key);

      const normalised = parameter.label.toLowerCase();
      const firstIndex = seenLabels.get(normalised);
      if (firstIndex !== undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["parameters", index, "label"],
          message: `Labels must be unique. Parameter ${index + 1} repeats parameter ${firstIndex + 1}.`,
        });
      } else {
        seenLabels.set(normalised, index);
      }
    });

    if (seenKeys.size !== PARAMETER_KEYS.length) {
      ctx.addIssue({
        code: "custom",
        path: ["parameters"],
        message: "Include all 10 inspection parameters.",
      });
    }
  });

export type UpdateInspectionParametersInput = z.input<typeof updateInspectionParametersSchema>;
export type UpdateInspectionParametersParsed = z.output<typeof updateInspectionParametersSchema>;
