param(
    [Parameter(Mandatory=$true)]
    [string]$ServerInstance,
    [Parameter(Mandatory=$true)]
    [string]$Database
)

$ErrorActionPreference = "Stop"
[Console]::InputEncoding  = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$connStr = "Server=$ServerInstance;Database=$Database;Integrated Security=True;TrustServerCertificate=True;Connection Timeout=5;Pooling=True;"
$conn = New-Object System.Data.SqlClient.SqlConnection($connStr)

$script:currentMessages = New-Object System.Collections.Generic.List[string]
$handler = [System.Data.SqlClient.SqlInfoMessageEventHandler]{
    param($sender, $e)
    if ($e.Message) {
        foreach ($line in ($e.Message -split "`r?`n")) {
            if ($line.Trim().Length -gt 0) {
                $script:currentMessages.Add($line)
            }
        }
    }
}
$conn.add_InfoMessage($handler)
$conn.FireInfoMessageEventOnUserErrors = $false

function Ensure-Open($targetDb) {
    if ($conn.State -ne [System.Data.ConnectionState]::Open) {
        $conn.Open()
    }
    if ($targetDb -and $conn.Database -ne $targetDb) {
        $conn.ChangeDatabase($targetDb)
    }
}

function Execute-Sql($targetDb, $sqlText, $timeoutSec) {
    $script:currentMessages.Clear()
    $res = [ordered]@{
        ok = $true
        error = $null
        messages = @()
        resultSets = New-Object System.Collections.Generic.List[object]
        rowsAffected = 0
    }
    try {
        Ensure-Open $targetDb
        $batches = [System.Text.RegularExpressions.Regex]::Split(
            $sqlText,
            '^\s*GO\s*(?:--.*)?$',
            [System.Text.RegularExpressions.RegexOptions]::Multiline -bor [System.Text.RegularExpressions.RegexOptions]::IgnoreCase
        )
        foreach ($batch in $batches) {
            $trimmed = $batch.Trim()
            if ($trimmed.Length -eq 0) { continue }
            $cmd = $conn.CreateCommand()
            $cmd.CommandText = $trimmed
            $cmd.CommandTimeout = $timeoutSec
            $reader = $cmd.ExecuteReader()
            try {
                do {
                    if ($reader.FieldCount -gt 0) {
                        $cols = @()
                        for ($i = 0; $i -lt $reader.FieldCount; $i++) {
                            $cn = $reader.GetName($i)
                            if ([string]::IsNullOrEmpty($cn)) { $cn = "(No column name)" }
                            $cols += $cn
                        }
                        $rows = New-Object System.Collections.Generic.List[object]
                        while ($reader.Read()) {
                            $row = @()
                            for ($i = 0; $i -lt $reader.FieldCount; $i++) {
                                if ($reader.IsDBNull($i)) {
                                    $row += $null
                                } else {
                                    $val = $reader.GetValue($i)
                                    if ($val -is [DateTime]) {
                                        $row += $val.ToString("yyyy-MM-dd")
                                    } elseif ($val -is [decimal] -or $val -is [double] -or $val -is [float]) {
                                        $row += [double]$val
                                    } elseif ($val -is [int] -or $val -is [long] -or $val -is [int16] -or $val -is [byte]) {
                                        $row += [long]$val
                                    } else {
                                        $row += $val.ToString()
                                    }
                                }
                            }
                            $rows.Add($row)
                        }
                        $res.resultSets.Add([ordered]@{
                            columns = $cols
                            rows = $rows
                        })
                    }
                    if ($reader.RecordsAffected -ge 0) {
                        $res.rowsAffected += $reader.RecordsAffected
                    }
                } while ($reader.NextResult())
            } finally {
                $reader.Close()
            }
        }
        $res.messages = $script:currentMessages.ToArray()
    } catch {
        $res.ok = $false
        $ex = $_.Exception
        while ($ex.InnerException -ne $null) { $ex = $ex.InnerException }
        $res.error = $ex.Message
        $res.messages = $script:currentMessages.ToArray()
        # Reset connection if broken
        try {
            if ($conn.State -ne [System.Data.ConnectionState]::Open) {
                $conn.Close()
            }
        } catch {}
    }
    return $res
}

# Signal ready
Write-Output '{"ready":true}'
[Console]::Out.Flush()

while ($true) {
    $line = [Console]::In.ReadLine()
    if ($null -eq $line) { break }
    if ([string]::IsNullOrWhiteSpace($line)) { continue }

    try {
        $req = $line | ConvertFrom-Json
        $targetDb = if ($req.database) { $req.database } else { $Database }
        $timeoutSec = if ($req.timeout) { [int]$req.timeout } else { 6 }
        $out = Execute-Sql $targetDb $req.sql $timeoutSec
        $resp = [ordered]@{
            id = $req.id
            result = $out
        }
        Write-Output ($resp | ConvertTo-Json -Depth 12 -Compress)
        [Console]::Out.Flush()
    } catch {
        $errResp = [ordered]@{
            id = 0
            result = [ordered]@{
                ok = $false
                error = $_.Exception.Message
                messages = @()
                resultSets = @()
                rowsAffected = 0
            }
        }
        Write-Output ($errResp | ConvertTo-Json -Depth 6 -Compress)
        [Console]::Out.Flush()
    }
}
