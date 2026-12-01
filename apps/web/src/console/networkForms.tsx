import { useState } from "react";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { CommandForm, Field } from "./CommandForm";
import { toIpPermission } from "./ruleInput";
import { useSecurityGroups } from "./useNames";

export function CreateSecurityGroupForm() {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  return (
    <CommandForm title="Create security group" submitLabel="Create security group"
      commands={() => [{ service: "ec2", action: "CreateSecurityGroup", params: { GroupName: name, Description: description } }]}>
      <Field label="Group name">{(id) => <Input id={id} required value={name} onChange={(e) => setName(e.target.value)} placeholder="web" />}</Field>
      <Field label="Description">{(id) => <Input id={id} required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="web servers" />}</Field>
    </CommandForm>
  );
}

export function AddInboundRuleForm() {
  const groups = useSecurityGroups();
  const [group, setGroup] = useState("");
  const [protocol, setProtocol] = useState<"tcp" | "-1">("tcp");
  const [ports, setPorts] = useState("");
  const [cidr, setCidr] = useState("0.0.0.0/0");
  return (
    <CommandForm title="Add inbound rule" submitLabel="Add inbound rule"
      commands={() => [{ service: "ec2", action: "AuthorizeSecurityGroupIngress",
        params: { GroupId: group, IpPermissions: [toIpPermission(protocol, ports, cidr)] } }]}>
      <Field label="Security group">
        {(id) => (
          <NativeSelect id={id} required value={group} onChange={(e) => setGroup(e.target.value)}>
            <NativeSelectOption value="">{groups.length ? "Choose a group" : "Create a security group first"}</NativeSelectOption>
            {groups.map((g) => <NativeSelectOption key={g.id} value={g.id}>{`${g.id} (${g.name})`}</NativeSelectOption>)}
          </NativeSelect>
        )}
      </Field>
      <Field label="Protocol">
        {(id) => (
          <NativeSelect id={id} value={protocol} onChange={(e) => setProtocol(e.target.value as "tcp" | "-1")}>
            <NativeSelectOption value="tcp">TCP</NativeSelectOption>
            <NativeSelectOption value="-1">All traffic</NativeSelectOption>
          </NativeSelect>
        )}
      </Field>
      {protocol === "tcp" && (
        <Field label="Port or range">
          {(id) => <Input id={id} value={ports} onChange={(e) => setPorts(e.target.value)} placeholder="80 or 8000-8080" className="font-mono" />}
        </Field>
      )}
      <Field label="Source CIDR">
        {(id) => <Input id={id} required value={cidr} onChange={(e) => setCidr(e.target.value)} placeholder="0.0.0.0/0" className="font-mono" />}
      </Field>
    </CommandForm>
  );
}
