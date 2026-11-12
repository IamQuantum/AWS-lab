// Pre-filled into Create role: lets EC2 instances assume the role (used from phase 3).
export const EC2_TRUST_JSON = JSON.stringify(
  {
    Version: "2012-10-17",
    Statement: [{ Effect: "Allow", Principal: { Service: "ec2.amazonaws.com" }, Action: "sts:AssumeRole" }],
  },
  null,
  2,
);
