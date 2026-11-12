// Terminal demo of the flagship permission story: npm run demo -w @aws-lab/engine
import { USER_ACTOR, authorize, connections, createState, execute, policyArn, type AuthDecision, type ServiceName, type State } from "../src/index";
import { allow, deny, policy } from "../src/testing/builders";

const OBJECT_ARN = "arn:aws:s3:::reports/q1.txt";
const TRUST = { Version: "2012-10-17", Statement: { Effect: "Allow", Principal: { Service: "ec2.amazonaws.com" }, Action: "sts:AssumeRole" } };
let state: State = createState();

function run(service: ServiceName, actor: string, action: string, params: Record<string, unknown>): void {
  const r = execute(state, { service, action, params, actor });
  let outcome: string;
  if (r.ok) {
    // For reads, also show why access was granted, from the same authorize() the engine used.
    outcome = action === "GetObject" ? `OK (${authorize(state, actor, "s3:GetObject", OBJECT_ARN).message})` : "OK";
  } else {
    const why = (r.error.details as AuthDecision | undefined)?.message;
    outcome = why ? `${r.error.code} (${why})` : `${r.error.code}: ${r.error.message}`;
  }
  console.log(`${actor.padEnd(9)} ${action.padEnd(17)} ${outcome}`);
  state = r.state;
}
const showConnections = () => console.log(`          connections: ${JSON.stringify(connections(state))}`);

run("s3", USER_ACTOR, "CreateBucket", { Bucket: "reports" });
run("s3", USER_ACTOR, "PutObject", { Bucket: "reports", Key: "q1.txt", Body: "hello" });
run("iam", USER_ACTOR, "CreateRole", { RoleName: "app", AssumeRolePolicyDocument: TRUST });
run("s3", "role:app", "GetObject", { Bucket: "reports", Key: "q1.txt" });
showConnections();
run("iam", USER_ACTOR, "CreatePolicy", { PolicyName: "ReadReports", PolicyDocument: policy(allow("s3:GetObject", "arn:aws:s3:::reports/*")) });
run("iam", USER_ACTOR, "AttachRolePolicy", { RoleName: "app", PolicyArn: policyArn("ReadReports") });
run("s3", "role:app", "GetObject", { Bucket: "reports", Key: "q1.txt" });
showConnections();
run("s3", USER_ACTOR, "PutBucketPolicy", { Bucket: "reports", Policy: policy(deny("s3:GetObject", "arn:aws:s3:::reports/*", "*")) });
run("s3", "role:app", "GetObject", { Bucket: "reports", Key: "q1.txt" });
run("s3", USER_ACTOR, "GetObject", { Bucket: "reports", Key: "q1.txt" });
showConnections();

console.log("\nFinal decision for role:app reading q1.txt:");
console.log(JSON.stringify(authorize(state, "role:app", "s3:GetObject", OBJECT_ARN), null, 2));
