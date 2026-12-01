import { useState } from "react";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { CommandForm, Field } from "./CommandForm";
import { useInstanceProfileNames, useSecurityGroups } from "./useNames";

export function LaunchInstanceForm() {
  const profiles = useInstanceProfileNames();
  const groups = useSecurityGroups();
  const [name, setName] = useState("");
  const [profile, setProfile] = useState("");
  const [group, setGroup] = useState("");
  return (
    <CommandForm title="Launch instance" submitLabel="Launch instance"
      // Only what the learner chose is sent, the way a launch from the AWS docs reads.
      commands={() => [{ service: "ec2", action: "RunInstances", params: {
        MinCount: 1, MaxCount: 1,
        ...(name.trim() && { Name: name.trim() }),
        ...(profile && { IamInstanceProfile: { Name: profile } }),
        ...(group && { SecurityGroupIds: [group] }),
      } }]}>
      <Field label="Name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} placeholder="web-1 (optional)" />}</Field>
      <Field label="Instance profile">
        {(id) => (
          <NativeSelect id={id} value={profile} onChange={(e) => setProfile(e.target.value)}>
            <NativeSelectOption value="">No instance profile</NativeSelectOption>
            {profiles.map((n) => <NativeSelectOption key={n} value={n}>{n}</NativeSelectOption>)}
          </NativeSelect>
        )}
      </Field>
      <Field label="Security group">
        {(id) => (
          <NativeSelect id={id} value={group} onChange={(e) => setGroup(e.target.value)}>
            <NativeSelectOption value="">No security group</NativeSelectOption>
            {groups.map((g) => <NativeSelectOption key={g.id} value={g.id}>{`${g.id} (${g.name})`}</NativeSelectOption>)}
          </NativeSelect>
        )}
      </Field>
    </CommandForm>
  );
}
