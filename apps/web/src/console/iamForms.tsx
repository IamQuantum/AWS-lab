import { listResources, policyArn, type RoleProps } from "@aws-lab/engine";
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { useLab } from "@/store/labStore";
import { CommandForm, Field } from "./CommandForm";
import { EC2_TRUST_JSON } from "./ec2Trust";

function useRoleNames(): string[] {
  const state = useLab((s) => s.state);
  return useMemo(() => listResources(state, "iam:role").map((r) => (r.props as RoleProps).name).sort(), [state]);
}

function RoleSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const names = useRoleNames();
  return (
    <Field label="Role">
      {(id) => (
        <NativeSelect id={id} required value={value} onChange={(e) => onChange(e.target.value)}>
          <NativeSelectOption value="">{names.length ? "Choose a role" : "Create a role first"}</NativeSelectOption>
          {names.map((n) => <NativeSelectOption key={n} value={n}>{n}</NativeSelectOption>)}
        </NativeSelect>
      )}
    </Field>
  );
}

function PolicyBox({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={label}>
      {(id) => <Textarea id={id} required value={value} onChange={(e) => onChange(e.target.value)} rows={8} spellCheck={false} className="font-mono text-xs" />}
    </Field>
  );
}

export function CreateRoleForm() {
  const [name, setName] = useState("");
  const [trust, setTrust] = useState(EC2_TRUST_JSON);
  return (
    <CommandForm title="Create role" submitLabel="Create role"
      commands={() => [{ service: "iam", action: "CreateRole", params: { RoleName: name, AssumeRolePolicyDocument: trust } }]}>
      <Field label="Role name">{(id) => <Input id={id} required value={name} onChange={(e) => setName(e.target.value)} placeholder="app" />}</Field>
      <PolicyBox label="Trust policy JSON" value={trust} onChange={setTrust} />
    </CommandForm>
  );
}

export function PutRolePolicyForm() {
  const [role, setRole] = useState("");
  const [name, setName] = useState("");
  const [doc, setDoc] = useState("");
  return (
    <CommandForm title="Inline policy" submitLabel="Save inline policy"
      commands={() => [{ service: "iam", action: "PutRolePolicy", params: { RoleName: role, PolicyName: name, PolicyDocument: doc } }]}>
      <RoleSelect value={role} onChange={setRole} />
      <Field label="Policy name">{(id) => <Input id={id} required value={name} onChange={(e) => setName(e.target.value)} placeholder="read-reports" />}</Field>
      <PolicyBox label="Policy JSON" value={doc} onChange={setDoc} />
    </CommandForm>
  );
}

export function CreateAndAttachPolicyForm() {
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [doc, setDoc] = useState("");
  return (
    <CommandForm title="Create and attach policy" submitLabel="Create and attach"
      // Attach runs only if CreatePolicy succeeded (CommandForm stops at the first failure).
      commands={() => [
        { service: "iam", action: "CreatePolicy", params: { PolicyName: name, PolicyDocument: doc } },
        { service: "iam", action: "AttachRolePolicy", params: { RoleName: role, PolicyArn: policyArn(name) } },
      ]}>
      <Field label="Policy name">{(id) => <Input id={id} required value={name} onChange={(e) => setName(e.target.value)} placeholder="ReadReports" />}</Field>
      <RoleSelect value={role} onChange={setRole} />
      <PolicyBox label="Policy JSON" value={doc} onChange={setDoc} />
    </CommandForm>
  );
}
